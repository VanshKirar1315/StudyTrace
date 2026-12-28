from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app
from app.models import SessionSegment, StudySession
from app.services.study_service import seconds_by_day, today_for
from tests.test_auth import API, client, fresh_database, register  # noqa: F401


def task(**extra):
    return {"title": "Joins", "planned_date": str(today_for("Asia/Kolkata")), **extra}


def test_task_crud_completion_and_pending(client):
    h = register(client)
    made = client.post(f"{API}/tasks", json=task(), headers=h).json()
    done = client.put(f"{API}/tasks/{made['id']}", json=task(status="completed"), headers=h).json()
    assert done["completed_at"]
    old = task(planned_date=str(date(2020, 1, 1)))
    assert client.post(f"{API}/tasks", json=old, headers=h).json()["status"] == "pending"
    assert client.delete(f"{API}/tasks/{made['id']}", headers=h).status_code == 204


def test_other_user_cannot_touch_my_task(client):
    h = register(client)
    made = client.post(f"{API}/tasks", json=task(), headers=h).json()
    other = register(TestClient(app), email="b@example.com")
    assert client.get(f"{API}/tasks", headers=other).json() == []
    assert client.delete(f"{API}/tasks/{made['id']}", headers=other).status_code == 404
    start = client.post(f"{API}/sessions/start", json={"task_id": made["id"]}, headers=other)
    assert start.status_code == 404


def test_timer_allows_one_session_and_pause_resume(client):
    h = register(client)
    assert client.post(f"{API}/sessions/start", json={}, headers=h).json()["running"] is True
    assert client.post(f"{API}/sessions/start", json={}, headers=h).status_code == 409
    assert client.post(f"{API}/sessions/pause", headers=h).json()["running"] is False
    assert client.post(f"{API}/sessions/resume", headers=h).json()["running"] is True
    assert client.post(f"{API}/sessions/end", json={}, headers=h).json()["ended_at"]
    assert client.get(f"{API}/sessions/active", headers=h).json() is None
    assert len(client.get(f"{API}/sessions", headers=h).json()) == 1


def test_paused_gap_is_not_counted_and_midnight_splits():
    # 23:30 to 00:30 IST, with a one hour pause, then 10 more minutes.
    start = datetime(2026, 1, 1, 18, 0, tzinfo=timezone.utc)
    segments = [
        SessionSegment(started_at=start, ended_at=start + timedelta(hours=1)),
        SessionSegment(started_at=start + timedelta(hours=2), ended_at=start + timedelta(hours=2, minutes=10)),
    ]
    totals = seconds_by_day([StudySession(segments=segments)], "Asia/Kolkata")
    assert totals[(date(2026, 1, 1), None)] == 1800
    assert totals[(date(2026, 1, 2), None)] == 1800 + 600


def test_dashboard_uses_real_records(client):
    h = register(client)
    empty = client.get(f"{API}/dashboard", headers=h).json()
    assert empty["score"] is None and empty["tasks_total"] == 0
    client.post(f"{API}/tasks", json=task(status="completed"), headers=h)
    filled = client.get(f"{API}/dashboard", headers=h).json()
    assert filled["tasks_done"] == 1 and filled["score"] == 40