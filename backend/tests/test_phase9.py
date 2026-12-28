from fastapi.testclient import TestClient

from tests.test_auth import API, client, fresh_database, register  # noqa: F401
from tests.test_phase8 import pair

from app.main import app


def card(client, who, key="chai_coffee"):
    reply = client.get(f"{API}/know", headers=who).json()
    return next(q for q in reply["questions"] if q["key"] == key)


def test_partner_answer_is_hidden_until_you_answer(client):
    a, b = pair(client)
    assert client.put(f"{API}/know/chai_coffee", json={"answer": "Chai, always"}, headers=b).status_code == 200
    hidden = card(client, a)
    assert hidden["partner_answered"] and hidden["theirs"] is None
    client.put(f"{API}/know/chai_coffee", json={"answer": "Coffee"}, headers=a)
    assert card(client, a)["theirs"] == "Chai, always"
    assert client.delete(f"{API}/know/chai_coffee", headers=a).status_code == 204
    assert card(client, a)["theirs"] is None
    assert client.put(f"{API}/know/nope", json={"answer": "x"}, headers=a).status_code == 404
    assert client.put(f"{API}/know/foodie", json={"answer": "   "}, headers=a).status_code == 422


def test_answers_stay_inside_the_workspace(client):
    a, b = pair(client)
    client.put(f"{API}/know/trip", json={"answer": "Beach"}, headers=a)
    client.post(f"{API}/workspace/leave", headers=a)
    assert client.get(f"{API}/know", headers=a).status_code == 409
    c = register(TestClient(app), email="c@example.com", name="Meera")
    code = client.post(f"{API}/workspace/invite", headers=a).json()["code"]
    client.post(f"{API}/workspace/join", json={"code": code}, headers=c)
    client.put(f"{API}/know/trip", json={"answer": "Mountains"}, headers=c)
    assert card(client, c, "trip")["theirs"] is None
    assert card(client, a, "trip")["mine"] is None