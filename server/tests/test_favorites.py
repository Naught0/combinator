import pytest

from app import db
from app.routes import favorites

URL = "/api/me/favorites"


def add(client, kind, value, title=None):
    return client.put(URL, json={"kind": kind, "value": value, "title": title})


def values(client):
    return [f["value"] for f in client.get(URL).json()]


def save_list(user, id="abc", name="Mine"):
    db.execute(
        "INSERT INTO saved_decks (id, user_id, source, deck_id, name, card_count, hash, "
        "card_names, created_at, updated_at) VALUES (?, ?, 'paste', ?, ?, 1, 'h', '', '', '')",
        (id, user["id"], id, name),
    )


def test_add_list_and_remove(client, client2):
    assert add(client, "user", "Bob").status_code == 204
    assert add(client, "deck", "moxfield/aB-c", "Krenko").status_code == 204
    assert client.get(URL).json() == [
        {"kind": "deck", "value": "moxfield/aB-c", "title": "Krenko"},
        {"kind": "user", "value": "bob", "title": "Bob"},
    ]
    assert client2.get(URL).json() == []
    client2.delete(URL, params={"kind": "user", "value": "bob"})
    client.delete(URL, params={"kind": "user", "value": "BOB"})
    assert values(client) == ["moxfield/aB-c"]


def test_usernames_ignore_case(client):
    add(client, "user", "Bob")
    add(client, "user", "BOB")
    assert values(client) == ["bob"]


@pytest.mark.parametrize(
    "kind,value",
    [
        ("user", "https://moxfield.com/decks/a"),
        ("deck", "abc"),
        ("deck", "elsewhere/abc"),
        ("deck", "moxfield/"),
        ("deck", "moxfield/a/b"),
        ("card", "Sol Ring"),
    ],
)
def test_rejects_bad_values(client, kind, value):
    assert add(client, kind, value).status_code == 422


def test_limit(client, monkeypatch):
    monkeypatch.setattr(favorites, "MAX_FAVORITES", 1)
    assert add(client, "user", "a").status_code == 204
    assert add(client, "user", "b").status_code == 400
    assert add(client, "user", "a").status_code == 204


def test_pasted_list_follows_its_saved_deck(client, user):
    save_list(user)
    add(client, "deck", "paste/abc", "Mine")
    db.execute("UPDATE saved_decks SET name = 'Renamed'")
    assert client.get(URL).json()[0]["title"] == "Renamed"
    assert client.delete("/api/me/decks/abc").status_code == 204
    assert db.fetch_one("SELECT COUNT(*) FROM user_favorites")[0] == 0


def test_needs_login(anon):
    assert anon.get(URL).status_code == 401
    assert add(anon, "user", "bob").status_code == 401


def test_deleting_the_account_wipes_favorites(client):
    add(client, "user", "bob")
    client.delete("/api/auth/me")
    assert db.fetch_one("SELECT COUNT(*) FROM user_favorites")[0] == 0
