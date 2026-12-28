# Must come before any app import: it sets the test settings the app reads.
from tests.test_auth import API, client, fresh_database, register  # noqa: F401, I001

import pytest

from app.core.config import get_settings
from app.services import file_store
from tests.test_collab import pair

PDF = b"%PDF-1.4\n% test file"


@pytest.fixture(autouse=True)
def uploads(tmp_path, monkeypatch):
    monkeypatch.setattr(get_settings(), "upload_dir", str(tmp_path))
    return tmp_path


def note(client, h, **extra):
    body = {"kind": "note", "title": "Joins", "body": "Left join keeps every left row.", **extra}
    reply = client.post(f"{API}/resources", json=body, headers=h)
    assert reply.status_code == 201, reply.text
    return reply.json()


def seen_by(client, h):
    return client.get(f"{API}/resources", headers=h).json()["items"]


def upload(client, h, name, data, **form):
    return client.post(f"{API}/resources/file", files={"file": (name, data)}, data=form, headers=h)


def test_notes_are_private_until_shared_and_partner_cannot_change_them(client):
    a, b = pair(client)
    mine = note(client, a, tags=["sql"])
    url = f"{API}/resources/{mine['id']}"
    assert seen_by(client, b) == []
    client.put(url, json={"title": "Joins", "shared": True}, headers=a)
    assert [(i["title"], i["mine"]) for i in seen_by(client, b)] == [("Joins", False)]
    assert client.put(url, json={"title": "Hacked"}, headers=b).status_code == 404
    assert client.delete(url, headers=b).status_code == 404


def test_links_must_be_web_addresses(client):
    h = register(client)
    for url in ("", "javascript:alert(1)", "file:///etc/passwd"):
        body = {"kind": "link", "title": "x", "url": url}
        assert client.post(f"{API}/resources", json=body, headers=h).status_code == 422
    assert client.post(f"{API}/resources", json={"kind": "note", "title": "x", "shared": True}, headers=h).status_code == 409


def test_upload_download_and_delete(client, uploads):
    a, b = pair(client)
    reply = upload(client, a, "../../evil name.pdf", PDF, tags="dbms, unit 2")
    assert reply.status_code == 201, reply.text
    item = reply.json()
    assert item["file_name"] == "evil name.pdf" and item["tags"] == ["dbms", "unit 2"]
    stored = list(uploads.iterdir())
    assert len(stored) == 1 and stored[0].suffix == ""
    url = f"{API}/resources/{item['id']}"
    assert client.get(f"{url}/file", headers=b).status_code == 404  # still private
    assert client.get(f"{url}/file").status_code == 401
    client.put(url, json={"title": "Notes", "shared": True}, headers=a)
    got = client.get(f"{url}/file", headers=b)
    assert got.content == PDF and got.headers["content-disposition"].startswith("attachment")
    assert client.delete(url, headers=a).status_code == 204
    assert list(uploads.iterdir()) == []


def test_upload_checks_content_type_and_size(client, uploads):
    h = register(client)
    assert upload(client, h, "a.pdf", b"<script>alert(1)</script>").status_code == 415
    assert upload(client, h, "a.html", b"<html></html>").status_code == 415
    assert upload(client, h, "a.png", PDF).status_code == 415
    assert upload(client, h, "a.txt", b"").status_code == 422
    assert upload(client, h, "a.txt", b"a" * (file_store.MAX_BYTES + 1)).status_code == 413
    assert upload(client, h, "a.txt", b"hello").status_code == 201
    assert len(list(uploads.iterdir())) == 1


def test_chat_is_between_partners_and_marks_seen(client):
    a, b = pair(client)
    assert client.post(f"{API}/chat", json={"body": "  "}, headers=a).status_code == 422
    for text in ("Hi", "Study at 8?"):
        assert client.post(f"{API}/chat", json={"body": text}, headers=a).status_code == 201
    theirs = client.get(f"{API}/chat", headers=b).json()
    assert [m["body"] for m in theirs["messages"]] == ["Hi", "Study at 8?"] and theirs["unread"] == 2
    notices = client.get(f"{API}/notifications", headers=b).json()
    assert sum("sent you a message" in n["text"] for n in notices) == 1
    client.post(f"{API}/chat/read", headers=b)
    assert all(m["seen"] for m in client.get(f"{API}/chat", headers=a).json()["messages"])
    older = client.get(f"{API}/chat?limit=1", headers=a).json()
    assert older["has_more"] and [m["body"] for m in older["messages"]] == ["Study at 8?"]


def test_leaving_hides_chat_and_shared_resources_from_a_new_partner(client):
    a, b = pair(client)
    note(client, a, shared=True)
    client.post(f"{API}/chat", json={"body": "secret plan"}, headers=a)
    client.post(f"{API}/workspace/leave", headers=a)
    assert seen_by(client, b) == []
    assert client.get(f"{API}/chat", headers=b).json()["messages"] == []
    assert client.post(f"{API}/chat", json={"body": "hello?"}, headers=b).status_code == 409
    c = register(client, email="c@example.com", name="Chand")
    code = client.post(f"{API}/workspace/invite", headers=b).json()["code"]
    assert client.post(f"{API}/workspace/join", json={"code": code}, headers=c).status_code == 204
    for person in (b, c):
        assert client.get(f"{API}/chat", headers=person).json()["messages"] == []
    assert seen_by(client, c) == []


def send_file(client, h, kind, name, data):
    return client.post(f"{API}/chat/file", files={"file": (name, data)}, data={"kind": kind}, headers=h)


def test_chat_attachments_are_checked_and_private(client, uploads):
    a, b = pair(client)
    assert send_file(client, a, "document", "n.pdf", PDF).status_code == 201
    assert send_file(client, a, "video", "v.mp4", b"\x00\x00\x00\x18ftypmp42").status_code == 201
    assert send_file(client, a, "audio", "voice.webm", b"\x1a\x45\xdf\xa3data").status_code == 201
    assert send_file(client, a, "image", "n.pdf", PDF).status_code == 415
    assert send_file(client, a, "video", "v.mp4", b"not a video").status_code == 415
    assert send_file(client, a, "exe", "a.exe", b"MZ").status_code == 422
    messages = client.get(f"{API}/chat", headers=b).json()["messages"]
    assert [m["kind"] for m in messages] == ["document", "video", "audio"]
    url = f"{API}/chat/{messages[0]['id']}/file"
    assert client.get(url, headers=b).content == PDF
    assert client.get(url).status_code == 401
    c = register(client, email="c@example.com", name="Chand")
    assert client.get(url, headers=c).status_code == 404
    client.post(f"{API}/workspace/leave", headers=a)
    assert client.get(url, headers=b).status_code == 404


def test_stickers_shared_list_and_typing(client):
    a, b = pair(client)
    assert client.post(f"{API}/chat/sticker", json={"sticker": "done"}, headers=a).status_code == 201
    assert client.post(f"{API}/chat/sticker", json={"sticker": "<b>"}, headers=a).status_code == 422
    client.post(f"{API}/chat", json={"body": "see https://example.com"}, headers=a)
    send_file(client, a, "document", "n.pdf", PDF)
    shared = client.get(f"{API}/chat/shared", headers=b).json()
    assert len(shared["links"]) == 1 and len(shared["documents"]) == 1 and shared["media"] == []
    with client.websocket_connect(f"{API}/workspace/ws?ticket=" + client.post(
            f"{API}/workspace/ticket", headers=b).json()["ticket"]) as socket:
        assert client.post(f"{API}/chat/typing", headers=a).status_code == 204
        assert socket.receive_json() == {"type": "typing"}
    assert client.get(f"{API}/chat/avatar", headers=a).status_code == 404


def test_gifs_only_from_giphy(client):
    a, b = pair(client)
    good = "https://media2.giphy.com/media/abc/200.gif?cid=1&rid=200.gif"
    assert client.post(f"{API}/chat/gif", json={"url": good}, headers=a).status_code == 201
    for bad in ("https://evil.com/a.gif", "http://media.giphy.com/a.gif", "https://media.giphy.com.evil.com/a.gif",
                "https://evil.com/https://media.giphy.com/a.gif", "javascript:alert(1)"):
        assert client.post(f"{API}/chat/gif", json={"url": bad}, headers=a).status_code == 422
    assert client.get(f"{API}/chat/shared", headers=b).json()["media"][0]["body"] == good


def test_call_signals_reach_only_the_partner(client):
    a, b = pair(client)
    offer = {"kind": "offer", "call_id": "12345678", "video": True, "data": "sdp"}
    assert client.post(f"{API}/chat/call/signal", json=offer, headers=a).status_code == 409  # partner offline
    ticket = client.post(f"{API}/workspace/ticket", headers=b).json()["ticket"]
    with client.websocket_connect(f"{API}/workspace/ws?ticket={ticket}") as socket:
        assert client.post(f"{API}/chat/call/signal", json=offer, headers=a).status_code == 204
        assert socket.receive_json() == {"type": "signal", **offer}
        answer = {**offer, "kind": "answer"}
        client.post(f"{API}/chat/call/signal", json=answer, headers=b)
        assert socket.receive_json() == {"type": "signal", "kind": "handled", "call_id": "12345678"}
    stranger = register(client, email="c@example.com", name="Chand")
    assert client.post(f"{API}/chat/call/signal", json=offer, headers=stranger).status_code == 409
    assert client.post(f"{API}/chat/call/signal", json=offer).status_code == 401