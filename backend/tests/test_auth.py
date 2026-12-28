import os
from io import BytesIO

os.environ.setdefault("DATABASE_URL", "sqlite:///./test.db")
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-long-enough-123")
os.environ["COOKIE_SECURE"] = "false"
os.environ["REGISTRATION_CODE"] = ""

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.core.database import Base, engine
from app.main import app
from app.services import auth as auth_service

API = "/api/v1"
USER = {"name": "Asha", "email": "asha@example.com", "password": "correct-horse-1"}


@pytest.fixture(autouse=True)
def fresh_database():
    # Never point these tests at a database you care about: tables are dropped.
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    auth_service._failures.clear()
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def client():
    return TestClient(app)


def register(client, **extra):
    reply = client.post(f"{API}/auth/register", json={**USER, **extra})
    assert reply.status_code == 201, reply.text
    return {"Authorization": f"Bearer {reply.json()['access_token']}"}


def test_register_hides_password_and_rejects_duplicates(client):
    reply = client.post(f"{API}/auth/register", json=USER)
    assert reply.status_code == 201
    assert "password" not in str(reply.json()["user"])
    assert "httponly" in reply.headers["set-cookie"].lower()
    again = client.post(f"{API}/auth/register", json={**USER, "email": "ASHA@example.com"})
    assert again.status_code == 409


def test_protected_route_needs_a_token(client):
    assert client.get(f"{API}/users/me").status_code == 401
    bad = {"Authorization": "Bearer nonsense"}
    assert client.get(f"{API}/users/me", headers=bad).status_code == 401


def test_login_and_throttle(client):
    register(client)
    good = {"email": USER["email"], "password": USER["password"]}
    assert client.post(f"{API}/auth/login", json=good).status_code == 200
    wrong = {**good, "password": "wrong-password"}
    for _ in range(auth_service.MAX_FAILURES):
        assert client.post(f"{API}/auth/login", json=wrong).status_code == 401
    assert client.post(f"{API}/auth/login", json=wrong).status_code == 429


def test_refresh_rotates_and_reuse_signs_out_everywhere(client):
    register(client)
    old = client.cookies.get("st_refresh")
    reply = client.post(f"{API}/auth/refresh")
    assert reply.status_code == 200
    assert client.cookies.get("st_refresh") != old
    headers = {"Authorization": f"Bearer {reply.json()['access_token']}"}

    thief = TestClient(app)
    thief.cookies.set("st_refresh", old, path="/api/v1/auth")
    assert thief.post(f"{API}/auth/refresh").status_code == 401
    assert client.get(f"{API}/users/me", headers=headers).status_code == 401


def test_logout_takes_effect_immediately(client):
    headers = register(client)
    assert client.post(f"{API}/auth/logout").status_code == 204
    assert client.get(f"{API}/users/me", headers=headers).status_code == 401


def test_profile_update_and_validation(client):
    headers = register(client)
    profile = {"name": "Asha K", "bio": "SQL", "timezone": "Asia/Kolkata", "daily_target_minutes": 180}
    reply = client.put(f"{API}/users/me", json=profile, headers=headers)
    assert reply.json()["daily_target_minutes"] == 180
    bad = {**profile, "timezone": "Mars/Base"}
    assert client.put(f"{API}/users/me", json=bad, headers=headers).status_code == 422


def test_password_change_signs_out_other_devices(client):
    headers = register(client)
    other = TestClient(app)
    second = other.post(f"{API}/auth/login", json={"email": USER["email"], "password": USER["password"]})
    other_headers = {"Authorization": f"Bearer {second.json()['access_token']}"}
    body = {"current_password": USER["password"], "new_password": "brand-new-pass-2"}
    assert client.put(f"{API}/users/me/password", json=body, headers=headers).status_code == 204
    assert client.get(f"{API}/users/me", headers=headers).status_code == 200
    assert other.get(f"{API}/users/me", headers=other_headers).status_code == 401


def test_avatar_accepts_images_only(client):
    headers = register(client)
    fake = {"file": ("me.png", b"not an image", "image/png")}
    assert client.put(f"{API}/users/me/avatar", files=fake, headers=headers).status_code == 415
    buffer = BytesIO()
    Image.new("RGB", (600, 400), "purple").save(buffer, "PNG")
    real = {"file": ("me.png", buffer.getvalue(), "image/png")}
    assert client.put(f"{API}/users/me/avatar", files=real, headers=headers).status_code == 200
    picture = client.get(f"{API}/users/me/avatar", headers=headers)
    assert Image.open(BytesIO(picture.content)).size == (256, 256)
