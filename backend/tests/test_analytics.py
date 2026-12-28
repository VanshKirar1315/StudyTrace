from datetime import datetime, timedelta, timezone

# Must come before any app import: it sets the test settings the app reads.
from tests.test_auth import API, client, fresh_database, register  # noqa: F401, I001

from app.models import SessionSegment, StudySession
from app.services.study_service import seconds_by_hour, today_for
from tests.test_collab import pair


def test_hours_are_split_at_the_local_hour():
    start = datetime(2026, 1, 1, 14, 0, tzinfo=timezone.utc)  # 7:30 pm in India
    session = StudySession(segments=[SessionSegment(started_at=start, ended_at=start + timedelta(hours=1))])
    hours = seconds_by_hour([session], "Asia/Kolkata", {start.date()})
    assert hours[19] == 1800 and hours[20] == 1800 and sum(hours) == 3600


def test_empty_account_has_no_invented_numbers(client):
    h = register(client)
    data = client.get(f"{API}/analytics", headers=h).json()
    assert data["total_minutes"] == 0 and data["subjects"] == [] and data["streak"] == 0
    assert len(data["daily"]) == 30 and len(data["weeks"]) == 6
    assert client.get(f"{API}/analytics?days=8", headers=h).status_code == 422
    assert client.get(f"{API}/analytics").status_code == 401


def test_counts_only_my_own_tasks(client):
    a, b = pair(client)
    body = {"title": "Joins", "planned_date": str(today_for("Asia/Kolkata")), "status": "completed"}
    client.post(f"{API}/tasks", json=body, headers=a)
    mine = client.get(f"{API}/analytics?days=7", headers=a).json()
    assert (mine["tasks_planned"], mine["tasks_done"], mine["streak"]) == (1, 1, 1)
    assert client.get(f"{API}/analytics?days=7", headers=b).json()["tasks_planned"] == 0