from app.services.study_service import today_for
from tests.test_auth import API, client, fresh_database, register  # noqa: F401
from tests.test_collab import pair


def mine(client, h):
    return client.get(f"{API}/roadmaps", headers=h).json()["mine"]


def make(client, h, **extra):
    return client.post(f"{API}/roadmaps", json={"title": "Analyst", **extra}, headers=h)


def test_template_copy_status_and_percent(client):
    h = register(client)
    assert make(client, h, template="Data Analyst").status_code == 201
    assert make(client, h, template="Astronaut").status_code == 422
    roadmap = mine(client, h)[0]
    assert roadmap["total"] == 9 and roadmap["percent"] == 0
    skill = roadmap["skills"][0]["id"]
    client.put(f"{API}/roadmaps/skills/{skill}", json={"status": "completed"}, headers=h)
    assert mine(client, h)[0]["percent"] == 11


def test_completed_task_counts_as_practice(client):
    h = register(client)
    make(client, h)
    rid = mine(client, h)[0]["id"]
    client.post(f"{API}/roadmaps/{rid}/skills", json={"stage": "Basics", "name": "SQL"}, headers=h)
    skill = mine(client, h)[0]["skills"][0]["id"]
    body = {"title": "Joins", "planned_date": str(today_for("Asia/Kolkata"))}
    task = client.post(f"{API}/tasks", json=body, headers=h).json()["id"]
    client.put(f"{API}/roadmaps/skills/{skill}/tasks/{task}", json={"linked": True}, headers=h)
    assert mine(client, h)[0]["skills"][0]["tasks_done"] == 0
    client.put(f"{API}/tasks/{task}", json={**body, "status": "completed"}, headers=h)
    after = mine(client, h)[0]["skills"][0]
    # Practice is counted, but only the person marks a skill completed.
    assert after["tasks_done"] == 1 and after["status"] == "not_started"


def test_only_web_links_are_saved(client):
    h = register(client)
    make(client, h, template="Data Analyst")
    skill = mine(client, h)[0]["skills"][0]["id"]
    url = f"{API}/roadmaps/skills/{skill}/resources"
    assert client.post(url, json={"title": "x", "url": "javascript:alert(1)"}, headers=h).status_code == 422
    assert client.post(url, json={"title": "Docs", "url": "https://example.com"}, headers=h).status_code == 201
    rid = mine(client, h)[0]["id"]
    project = {"title": "Dashboard", "url": "https://example.com"}
    assert client.post(f"{API}/roadmaps/{rid}/projects", json=project, headers=h).status_code == 201
    assert mine(client, h)[0]["projects"][0]["title"] == "Dashboard"


def test_partner_sees_only_shared_names_and_cannot_edit(client):
    a, b = pair(client)
    make(client, a, template="Data Analyst")
    roadmap = mine(client, a)[0]
    seen = lambda: client.get(f"{API}/roadmaps", headers=b).json()["partner"]
    assert seen() == []
    client.put(f"{API}/roadmaps/{roadmap['id']}/sharing", json={"shared": True}, headers=a)
    assert "resources" not in seen()[0]["skills"][0] and "tasks" not in seen()[0]["skills"][0]
    skill = roadmap["skills"][0]["id"]
    assert client.put(f"{API}/roadmaps/skills/{skill}", json={"status": "completed"}, headers=b).status_code == 404
    assert client.delete(f"{API}/roadmaps/{roadmap['id']}", headers=b).status_code == 404
    client.post(f"{API}/workspace/leave", headers=a)
    assert mine(client, a)[0]["shared"] is False