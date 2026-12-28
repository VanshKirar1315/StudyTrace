from datetime import datetime, timedelta, timezone
from io import BytesIO

from fastapi.testclient import TestClient
from pypdf import PdfReader

from tests.test_auth import API, client, fresh_database, register  # noqa: F401

from app.core.database import SessionLocal
from app.main import app
from app.models import SessionSegment, StudySession, Task, User
from app.services import guide
from app.services.study_service import today_for

TODAY = today_for("Asia/Kolkata")


def task(**extra):
    return {"title": "Joins", "planned_date": str(TODAY), **extra}


def seed(sessions=0, tasks=0):
    """History older than today, written straight into the database."""
    with SessionLocal() as db:
        user = db.query(User).order_by(User.created_at).first()
        for i in range(sessions):
            start = datetime.now(timezone.utc) - timedelta(days=i + 1, hours=i % 5)
            row = StudySession(user_id=user.id, started_at=start)
            at = start
            for run in [[50], [15], [8, 8, 8]][i % 3]:
                row.segments.append(SessionSegment(started_at=at, ended_at=at + timedelta(minutes=run)))
                at += timedelta(minutes=run + 5)
            row.ended_at = at
            db.add(row)
        for i in range(tasks):
            day = TODAY - timedelta(days=tasks - i)
            short = i % 2 == 0
            db.add(Task(user_id=user.id, title=f"t{i}", planned_date=day, estimated_minutes=20 if short else 120,
                        status="completed" if short else "not_started",
                        completed_at=datetime(day.year, day.month, day.day, 6, tzinfo=timezone.utc) if short else None))
        db.commit()


def test_moving_a_task_later_is_remembered_and_reported(client):
    h = register(client)
    made = client.post(f"{API}/tasks", json=task(), headers=h).json()
    later = task(planned_date=str(TODAY + timedelta(days=8)))
    client.put(f"{API}/tasks/{made['id']}", json=later, headers=h)
    report = client.get(f"{API}/reports", headers=h).json()
    assert report["carried"] == 1 and report["tasks_total"] == 0


def test_report_and_pdf(client):
    h = register(client)
    assert client.get(f"{API}/reports", headers=h).json()["score"] is None
    client.post(f"{API}/tasks", json=task(title="Revise <b> & joins", status="completed"), headers=h)
    for period in ("week", "month"):
        data = client.get(f"{API}/reports?period={period}", headers=h).json()
        assert data["tasks_done"] == 1 and data["bars"]
        reply = client.get(f"{API}/reports/pdf?period={period}&partner=true", headers=h)
        assert reply.headers["content-type"] == "application/pdf"
        text = "".join(p.extract_text() for p in PdfReader(BytesIO(reply.content)).pages)
        assert "Revise <b> & joins" in text
    assert client.get(f"{API}/reports?period=year", headers=h).status_code == 422


def test_pdf_holds_only_what_the_partner_shared(client):
    h = register(client)
    other = register(TestClient(app), email="b@example.com", name="Ravi")
    code = client.post(f"{API}/workspace/invite", headers=h).json()["code"]
    assert client.post(f"{API}/workspace/join", json={"code": code}, headers=other).status_code < 300
    client.post(f"{API}/tasks", json=task(title="SECRETTASK"), headers=other)
    seen = client.post(f"{API}/tasks", json=task(title="OPENTASK"), headers=other).json()
    assert client.put(f"{API}/workspace/tasks/{seen['id']}", json={"shared": True}, headers=other).status_code < 300

    def text(query=""):
        reply = client.get(f"{API}/reports/pdf{query}", headers=h)
        return "".join(p.extract_text() for p in PdfReader(BytesIO(reply.content)).pages)

    assert "OPENTASK" not in text()
    with_partner = text("?partner=true")
    assert "OPENTASK" in with_partner and "SECRETTASK" not in with_partner


def test_insights_wait_for_data_then_train(client):
    h = register(client)
    empty = client.get(f"{API}/insights", headers=h).json()
    assert not empty["styles"]["ready"] and not empty["model"]["ready"] and empty["time"]["suggestion"] is None
    seed(sessions=36, tasks=80)
    client.post(f"{API}/tasks", json=task(title="Long one", estimated_minutes=120), headers=h)
    data = client.get(f"{API}/insights", headers=h).json()
    assert data["focus"]["days"] is not None and data["sessions"] == 36
    assert len(data["styles"]["styles"]) == 3
    assert data["model"]["useful"] and data["model"]["accuracy"] > data["model"]["baseline"]
    assert data["predictions"][0]["percent"] < 50
    other = register(TestClient(app), email="b@example.com")
    assert client.get(f"{API}/insights", headers=other).json()["sessions"] == 0


def test_classifier_on_phrases_it_was_not_trained_on():
    unseen = {
        "where should i begin for data analyst": "start",
        "ml kaise seekhu shuru se": "start",
        "python pehle ya maths": "order",
        "what comes after sql": "next",
        "what to study this week": "week",
        "is hafte ka plan do": "week",
        "check if i am ready": "ready",
        "why should i learn statistics": "why",
        "tell me today's weather": "other",
    }
    wrong = {text: guide.understand(text) for text, want in unseen.items() if guide.understand(text) != want}
    assert not wrong, wrong


def test_guide_asks_role_checks_knowledge_and_adds_tasks(client):
    h = register(client)
    reply = client.post(f"{API}/guide/ask", json={"text": "where do i start"}, headers=h).json()
    assert reply["roles"]
    reply = client.post(f"{API}/guide/ask", json={"text": "ML seekhna hai kahan se start karun"}, headers=h).json()
    assert reply["role"] == "ml" and "Pehle Python" in reply["text"]
    for _ in range(3):
        q = client.get(f"{API}/guide/check?step=python", headers=h).json()
        right = guide.STEPS["python"]["questions"][q["question"]][2]
        done = client.post(f"{API}/guide/answer", json={"step": "python", "question": q["question"], "choice": right},
                           headers=h).json()
    assert done["mastered"]
    found = client.get(f"{API}/guide/path?role=ml", headers=h).json()
    assert found["steps"][0]["state"] == "done" and found["current"] == "desc_stats"
    assert client.post(f"{API}/guide/tasks", json={"step": "desc_stats"}, headers=h).json()["added"] == 2
    assert client.post(f"{API}/guide/tasks", json={"step": "desc_stats"}, headers=h).json()["added"] == 0
    assert client.get(f"{API}/guide/check?step=projects", headers=h).status_code == 404