from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from tests.test_auth import API, client, fresh_database, register  # noqa: F401

from app.core.database import SessionLocal
from app.main import app
from app.models import RaceEntry, SessionSegment, StudySession, User, WorkspaceMember
from app.services import voice_plan


def plan(text, subjects=(), current=()):
    return [(i["title"], i["minutes"]) for i in voice_plan.parse(text, list(subjects), list(current))["items"]]


@pytest.mark.parametrize("text,expected", [
    ("Aaj ek ghanta probability, phir 45 minute DSA, uske baad aadha ghanta DBMS",
     [("Probability", 60), ("DSA", 45), ("DBMS", 30)]),
    ("I'll do probability for 1 hour then DSA for 30 minutes", [("Probability", 60), ("DSA", 30)]),
    ("do ghante data structures and algorithms aur 20 min english", [("Data Structures And Algorithms", 120), ("English", 20)]),
    ("dedh ghanta signals", [("Signals", 90)]),
    ("today probability and DBMS", [("Probability", 30), ("DBMS", 30)]),
    ("2 hours and a half of maths", [("Maths", 150)]),
    ("आज एक घंटा गणित फिर 30 मिनट अंग्रेजी", [("गणित", 60), ("अंग्रेजी", 30)]),
])
def test_sentences_become_plans(text, expected):
    assert plan(text) == expected


def test_plan_can_be_edited_by_voice():
    current = [{"title": "DSA", "minutes": 45}, {"title": "DBMS", "minutes": 30}]
    assert plan("DSA ko 30 minute karo", current=current) == [("DSA", 30), ("DBMS", 30)]
    assert plan("remove DBMS", current=current) == [("DSA", 45)]


def pair(client):
    a = register(client)
    b = register(TestClient(app), email="b@example.com", name="Ravi Kumar")
    code = client.post(f"{API}/workspace/invite", headers=a).json()["code"]
    client.post(f"{API}/workspace/join", json={"code": code}, headers=b)
    return a, b


def study(email_index, minutes, ago=timedelta(hours=1)):
    with SessionLocal() as db:
        user = db.query(User).order_by(User.created_at).all()[email_index]
        start = datetime.now(timezone.utc) - ago
        end = start + timedelta(minutes=minutes)
        db.add(StudySession(user_id=user.id, started_at=start, ended_at=end,
                            segments=[SessionSegment(started_at=start, ended_at=end)]))
        db.commit()


def joined_earlier():
    with SessionLocal() as db:
        for entry in db.query(RaceEntry):
            entry.joined_at = datetime.now(timezone.utc) - timedelta(hours=3)
        db.commit()


def test_study_before_joining_does_not_count(client):
    a, b = pair(client)
    study(0, 70, timedelta(minutes=80))
    for who in (a, b):
        client.post(f"{API}/rewards/race", json={"minutes": 60}, headers=who)
    race = client.get(f"{API}/rewards/race", headers=a).json()
    assert race["me"]["minutes"] == 0 and race["winner"] is None


def test_race_treat_and_winner(client):
    a, b = pair(client)
    assert client.post(f"{API}/rewards/race", json={"minutes": 60}, headers=a).status_code == 201
    assert client.post(f"{API}/rewards/race", json={"minutes": 90}, headers=a).status_code == 409
    client.put(f"{API}/rewards/treat", json={"treat": "Chai"}, headers=a)
    assert client.post(f"{API}/rewards/treat/agree", json={"treat": "Chai"}, headers=a).status_code == 409
    assert client.post(f"{API}/rewards/treat/agree", json={"treat": "Pizza"}, headers=b).status_code == 409
    assert client.post(f"{API}/rewards/treat/agree", json={"treat": "Chai"}, headers=b).status_code == 200
    joined_earlier()
    study(0, 70, timedelta(minutes=80))
    race = client.get(f"{API}/rewards/race", headers=a).json()
    assert race["winner"] is None and race["partner"] == {"name": "Ravi", "joined": False}
    client.post(f"{API}/rewards/race", json={"minutes": 60}, headers=b)
    joined_earlier()
    race = client.get(f"{API}/rewards/race", headers=a).json()
    assert race["winner"] == "me" and race["owed"][0]["treat"] == "Chai"
    week = race["owed"][0]["week"]
    assert client.post(f"{API}/rewards/treat/received?week={week}", headers=b).status_code == 404
    assert client.post(f"{API}/rewards/treat/received?week={week}", headers=a).status_code == 200
    assert client.put(f"{API}/rewards/treat", json={"treat": "Momos"}, headers=b).status_code == 409


def test_cards_come_from_timer_sessions(client):
    a, _ = pair(client)
    client.post(f"{API}/tasks", json={"title": "x", "planned_date": "2026-01-01", "status": "completed"}, headers=a)
    assert not any(c["earned"] for c in client.get(f"{API}/rewards/cards", headers=a).json())
    for day in range(3):
        study(0, 95, timedelta(days=day, hours=2))
    earned = {c["key"] for c in client.get(f"{API}/rewards/cards", headers=a).json() if c["earned"]}
    assert earned == {"spark", "diver"}


def test_journey_needs_sharing_to_level_up(client):
    a, _ = pair(client)
    with SessionLocal() as db:
        for member in db.query(WorkspaceMember):
            member.created_at = datetime.now(timezone.utc) - timedelta(days=40)
            member.share_study_time = False
        db.commit()
    for who in (0, 1):
        for days in (2, 10, 20, 30):
            study(who, 30, timedelta(days=days))
    hidden = client.get(f"{API}/rewards/journey", headers=a).json()
    assert hidden["days"] == 41 and hidden["weeks"] is None and hidden["level"] == 0
    with SessionLocal() as db:
        for member in db.query(WorkspaceMember):
            member.share_study_time = True
        db.commit()
    shown = client.get(f"{API}/rewards/journey", headers=a).json()
    assert shown["weeks"] == 4 and shown["level"] == 2 and shown["minutes"] == 240


def test_solo_user_has_cards_but_no_race(client):
    a = register(client)
    assert client.get(f"{API}/rewards/race", headers=a).status_code == 409
    assert len(client.get(f"{API}/rewards/cards", headers=a).json()) == 5