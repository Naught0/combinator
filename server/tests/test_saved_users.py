import pytest

from app import db
from app.routes import saved_users

URL = "/api/me/users"


def save(client, name):
    return client.put(URL, json={"name": name}).status_code


def names(client):
    return [u["name"] for u in client.get(URL).json()]


def test_save_list_and_remove(client, client2):
    assert save(client, "Bob") == 204
    assert save(client, "amy") == 204
    assert names(client) == ["amy", "Bob"]
    assert names(client2) == []
    client2.delete(URL, params={"name": "Bob"})
    client.delete(URL, params={"name": "BOB"})
    assert names(client) == ["amy"]


def test_names_ignore_case(client):
    save(client, "Bob")
    save(client, "BOB")
    assert names(client) == ["BOB"]


@pytest.mark.parametrize("name", ["", "a b", "https://moxfield.com/users/a", "a\n"])
def test_rejects_bad_names(client, name):
    assert save(client, name) == 422


def test_limit(client, monkeypatch):
    monkeypatch.setattr(saved_users, "MAX_SAVED_USERS", 1)
    assert save(client, "a") == 204
    assert save(client, "b") == 400
    assert save(client, "a") == 204


def test_kept_apart_from_history(client):
    save(client, "bob")
    client.put("/api/me/history", json={"kind": "user", "value": "amy"})
    assert [e["value"] for e in client.get("/api/me/history").json()] == ["amy"]
    client.delete("/api/me/history")
    assert client.get("/api/me/history").json() == []
    assert names(client) == ["bob"]


def test_needs_login(anon):
    assert anon.get(URL).status_code == 401
    assert save(anon, "bob") == 401


def test_deleting_the_account_removes_saved_users(client):
    save(client, "bob")
    client.delete("/api/auth/me")
    assert db.fetch_one("SELECT COUNT(*) FROM user_history")[0] == 0
