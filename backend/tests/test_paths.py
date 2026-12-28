from app.services.career_paths import PATHS, keys_of
from app.services.study_service import today_for
from tests.test_auth import API, client, fresh_database, register  # noqa: F401
from tests.test_collab import pair


def first_key(slug="data-analyst"):
    return next(iter(keys_of(slug)))


def test_every_path_has_unique_topics():
    assert len(PATHS) == 15
    for slug, path in PATHS.items():
        total = sum(len(subs) for topics in path["phases"].values() for _, subs in topics)
        assert total == len(keys_of(slug))


def test_tick_is_saved_and_can_be_undone(client):
    h = register(client)
    url = f"{API}/paths/data-analyst"
    key = first_key()
    assert client.put(f"{url}/ticks/{key}", json={"linked": True}, headers=h).status_code == 204
    client.put(f"{url}/ticks/{key}", json={"linked": True}, headers=h)
    assert client.get(url, headers=h).json()["done"] == [key]
    listed = client.get(f"{API}/paths", headers=h).json()["paths"]
    assert next(p for p in listed if p["slug"] == "data-analyst")["done"] == 1
    client.put(f"{url}/ticks/{key}", json={"linked": False}, headers=h)
    assert client.get(url, headers=h).json()["done"] == []
    assert client.put(f"{url}/ticks/nope", json={"linked": True}, headers=h).status_code == 404
    assert client.get(f"{API}/paths/nope", headers=h).status_code == 404


def test_partner_sees_ticks_only_when_shared(client):
    a, b = pair(client)
    url = f"{API}/paths/data-analyst"
    key = first_key()
    body = {"title": "Secret task", "planned_date": str(today_for("Asia/Kolkata"))}
    task = client.post(f"{API}/tasks", json=body, headers=a).json()["id"]
    client.put(f"{url}/ticks/{key}", json={"linked": True}, headers=a)
    assert client.put(f"{url}/topics/{key}/tasks/{task}", json={"linked": True}, headers=a).status_code == 204
    assert client.put(f"{url}/topics/{key}/tasks/{task}", json={"linked": True}, headers=b).status_code == 404
    assert client.get(url, headers=b).json()["partner_done"] is None
    client.put(f"{url}/sharing", json={"shared": True}, headers=a)
    seen = client.get(url, headers=b).json()
    assert seen["partner_done"] == [key] and seen["links"] == {} and seen["done"] == []
    client.post(f"{API}/workspace/leave", headers=a)
    assert client.get(url, headers=a).json()["shared"] is False