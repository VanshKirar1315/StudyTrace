from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

import pytest

from app.api.v1 import workspace
from app.main import app
from app.services.study_service import today_for
from tests.test_auth import API, client, fresh_database, register  # noqa: F401


def pair(client):
    a = register(client, name="Asha Rao")
    other = TestClient(app)
    b = register(other, name="Rahul Sharma", email="b@example.com")
    code = client.post(f"{API}/workspace/invite", headers=a).json()["code"]
    assert client.post(f"{API}/workspace/join", json={"code": code}, headers=b).status_code == 204
    return a, b


def new_task(client, h, title):
    body = {"title": title, "planned_date": str(today_for("Asia/Kolkata")), "status": "completed"}
    return client.post(f"{API}/tasks", json=body, headers=h).json()["id"]


def overview(client, h):
    return client.get(f"{API}/workspace", headers=h).json()


def test_invite_is_single_use_and_two_people_only(client):
    a, b = pair(client)
    assert overview(client, a)["partner"]["name"] == "Rahul Sharma"
    assert overview(client, b)["partner"]["name"] == "Asha Rao"
    assert client.post(f"{API}/workspace/invite", headers=a).status_code == 409
    third = register(TestClient(app), email="c@example.com")
    assert client.post(f"{API}/workspace/join", json={"code": "ABCD-EFGH"}, headers=third).status_code == 400


def test_own_code_is_refused(client):
    a = register(client)
    code = client.post(f"{API}/workspace/invite", headers=a).json()["code"]
    assert client.post(f"{API}/workspace/join", json={"code": code}, headers=a).status_code == 409


def test_everything_is_private_until_shared(client):
    a, b = pair(client)
    secret = new_task(client, a, "Secret task")
    seen = overview(client, b)["partner"]
    assert seen["tasks"] == [] and seen["minutes"] is None
    assert client.get(f"{API}/workspace/feed", headers=b).json() == []
    client.put(f"{API}/workspace/tasks/{secret}", json={"shared": True}, headers=a)
    assert [t["title"] for t in overview(client, b)["partner"]["tasks"]] == ["Secret task"]
    assert len(client.get(f"{API}/workspace/feed", headers=b).json()) == 1
    client.put(f"{API}/workspace/tasks/{secret}", json={"shared": False}, headers=a)
    assert client.get(f"{API}/workspace/feed", headers=b).json() == []
    # Partner cannot share or change my task.
    assert client.put(f"{API}/workspace/tasks/{secret}", json={"shared": True}, headers=b).status_code == 404


def test_reactions_replies_and_notifications(client):
    a, b = pair(client)
    task = new_task(client, a, "Joins")
    client.put(f"{API}/workspace/tasks/{task}", json={"shared": True}, headers=a)
    key = client.get(f"{API}/workspace/feed", headers=b).json()[0]["key"]
    body = {"item_key": key, "kind": "clap"}
    client.post(f"{API}/workspace/reactions", json=body, headers=b)
    client.post(f"{API}/workspace/replies", json={"item_key": key, "text": "Great!"}, headers=b)
    item = client.get(f"{API}/workspace/feed", headers=a).json()[0]
    assert item["reactions"][0]["kind"] == "clap" and item["replies"][0]["text"] == "Great!"
    client.post(f"{API}/workspace/reactions", json=body, headers=b)
    assert client.get(f"{API}/workspace/feed", headers=a).json()[0]["reactions"] == []
    notes = client.get(f"{API}/notifications", headers=a).json()
    assert any("Rahul replied: Great!" == n["text"] for n in notes)
    client.post(f"{API}/notifications/read", headers=a)
    assert all(n["read"] for n in client.get(f"{API}/notifications", headers=a).json())
    bad = {"item_key": "task:nope", "kind": "clap"}
    assert client.post(f"{API}/workspace/reactions", json=bad, headers=b).status_code == 404


def test_goal_permissions_progress_and_milestones(client):
    a, b = pair(client)
    make = lambda h, **x: client.post(f"{API}/goals", json={"title": "Solve", "target": 100, "unit": "problems", **x}, headers=h).json()
    private = make(a)
    visible = make(a, shared=True)
    together = make(a, together=True)
    ids = {g["id"] for g in client.get(f"{API}/goals", headers=b).json()}
    assert ids == {visible["id"], together["id"]}
    add = lambda g, h, n: client.post(f"{API}/goals/{g['id']}/progress", json={"amount": n}, headers=h)
    assert add(private, b, 1).status_code == 404
    assert add(visible, b, 1).status_code == 403
    add(together, a, 30)
    out = add(together, b, 20).json()
    assert (out["total"], out["your_total"]) == (50, 20)
    assert client.delete(f"{API}/goals/{together['id']}/progress/last", headers=b).status_code == 204
    m = client.post(f"{API}/goals/{together['id']}/milestones", json={"title": "Half"}, headers=a).json()["milestones"][0]
    url = f"{API}/goals/{together['id']}/milestones/{m['id']}"
    assert client.put(url, json={"done": True}, headers=b).status_code == 204
    assert any("reached" in i["text"] for i in client.get(f"{API}/workspace/feed", headers=a).json())


def test_leaving_makes_everything_private_again(client):
    a, b = pair(client)
    task = new_task(client, a, "Joins")
    client.put(f"{API}/workspace/tasks/{task}", json={"shared": True}, headers=a)
    client.post(f"{API}/goals", json={"title": "G", "target": 1, "unit": "x", "shared": True}, headers=a)
    assert client.post(f"{API}/workspace/leave", headers=a).status_code == 204
    assert overview(client, a)["shared_task_ids"] == []
    assert overview(client, b)["partner"] is None
    assert client.get(f"{API}/goals", headers=b).json() == []
    assert client.get(f"{API}/goals", headers=a).json()[0]["shared"] is False


def test_streak_counts_today(client):
    a = register(client)
    assert overview(client, a)["streak"] == 0
    new_task(client, a, "Done today")
    assert overview(client, a)["streak"] == 1


def test_live_ping_and_single_use_ticket():
    workspace._join_failures.clear()
    with TestClient(app) as c:
        a, b = pair(c)
        ticket = c.post(f"{API}/workspace/ticket", headers=b).json()["ticket"]
        with c.websocket_connect(f"{API}/workspace/ws?ticket={ticket}") as ws:
            c.post(f"{API}/workspace/cheer", json={"text": "Keep going"}, headers=a)
            assert ws.receive_json() == {"type": "changed"}
        with pytest.raises(WebSocketDisconnect):
            with c.websocket_connect(f"{API}/workspace/ws?ticket={ticket}") as ws:
                ws.receive_json()