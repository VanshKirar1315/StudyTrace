from tests.test_auth import client, fresh_database  # noqa: F401


def test_bare_address_opens_the_app(client):
    reply = client.get("/", follow_redirects=False)
    assert reply.status_code == 307 and reply.headers["location"].startswith("http")