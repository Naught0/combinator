import time

import pytest

from app import auth, const, db, deck_hash
from app.util import iso_utc


def test_card_hash_order_independent_and_dedup():
    assert deck_hash.card_hash(["a", "b"]) == deck_hash.card_hash(["b", "a", "a"])
    assert deck_hash.card_hash(["a"]) != deck_hash.card_hash(["b"])
    assert len(deck_hash.card_hash([])) == 64


def test_token_round_trip_tamper_expiry(monkeypatch):
    tok = deck_hash.issue_token("moxfield", "x", "h")
    src, did, h, issued = deck_hash.read_token(tok)
    assert (src, did, h) == ("moxfield", "x", "h")
    assert deck_hash.read_token(tok[:-2] + "zz") is None
    assert deck_hash.read_token("garbage") is None
    time.sleep(1.1)
    monkeypatch.setattr(deck_hash, "TOKEN_MAX_AGE_S", 0)
    assert deck_hash.read_token(tok) is None


def test_token_requires_secret(monkeypatch):
    monkeypatch.setattr(const, "SESSION_SECRET", "")
    assert deck_hash.issue_token("a", "b", "c") is None
    assert deck_hash.read_token("x") is None


def test_pack_unpack_round_trip():
    v = {"a": [1, 2, {"b": "é"}], "c": None}
    assert db.unpack_json(db.pack_json(v)) == v


def test_iso_utc():
    assert iso_utc("2024-01-02 03:04:05") == "2024-01-02T03:04:05Z"
    assert iso_utc("2024-01-02 03:04:05.123") == "2024-01-02T03:04:05.123Z"


# history
def test_history_auth_required(anon):
    assert anon.get("/api/me/history").status_code == 401
    assert anon.put("/api/me/history", json={"kind": "deck", "value": "x"}).status_code == 401
    assert anon.delete("/api/me/history").status_code == 401


def test_history_put_get_delete(client):
    assert client.put("/api/me/history", json={"kind": "deck", "value": "a", "title": "T", "source": "moxfield"}).status_code == 204
    client.put("/api/me/history", json={"kind": "user", "value": "bob"})
    rows = client.get("/api/me/history").json()
    assert len(rows) == 2
    assert all(r["visited_at"].endswith("Z") for r in rows)
    decks = client.get("/api/me/history", params={"kind": "deck"}).json()
    assert [r["value"] for r in decks] == ["a"] and decks[0]["title"] == "T"

    assert client.delete("/api/me/history", params={"kind": "deck", "value": "a"}).status_code == 204
    assert len(client.get("/api/me/history").json()) == 1
    assert client.delete("/api/me/history", params={"value": "bob"}).status_code == 400
    client.delete("/api/me/history")
    assert client.get("/api/me/history").json() == []


def test_history_cap_and_order(client):
    for i in range(55):
        client.put("/api/me/history", json={"kind": "deck", "value": f"d{i}"})
    client.put("/api/me/history", json={"kind": "user", "value": "u0"})
    rows = client.get("/api/me/history", params={"kind": "deck"}).json()
    assert len(rows) == 50
    assert rows[0]["value"] == "d54" and rows[-1]["value"] == "d5"
    assert len(client.get("/api/me/history", params={"kind": "user"}).json()) == 1


def test_history_upsert_moves_to_top(client):
    for v in ("a", "b"):
        client.put("/api/me/history", json={"kind": "deck", "value": v})
    client.put("/api/me/history", json={"kind": "deck", "value": "a", "title": "new"})
    rows = client.get("/api/me/history").json()
    assert [r["value"] for r in rows] == ["a", "b"] and rows[0]["title"] == "new"


def test_history_validation_and_isolation(client, client2):
    assert client.put("/api/me/history", json={"kind": "bad", "value": "x"}).status_code == 422
    assert client.put("/api/me/history", json={"kind": "deck", "value": ""}).status_code == 422
    assert client.get("/api/me/history", params={"kind": "bad"}).status_code == 422
    client.put("/api/me/history", json={"kind": "deck", "value": "mine"})
    assert client2.get("/api/me/history").json() == []


# auth
def test_me_and_soft_delete(client, user, anon):
    r = client.get("/api/auth/me")
    assert r.status_code == 200 and r.json()["username"] == "u"
    assert client.delete("/api/auth/me").status_code == 204
    assert db.fetch_one("SELECT deleted_at FROM users WHERE id=?", (user["id"],))[0] is not None
    client.cookies.set("session", user["cookie"])
    assert client.get("/api/auth/me").status_code == 401
    assert db.fetch_all("SELECT id FROM sessions WHERE user_id=?", (user["id"],)) == []


def test_bad_cookie_is_anonymous(anon):
    anon.cookies.set("session", "tampered")
    assert anon.get("/api/auth/me").status_code == 401


def test_soft_delete_wipes_history(client, user):
    client.put("/api/me/history", json={"kind": "user", "value": "bob"})
    assert db.fetch_one("SELECT COUNT(*) FROM user_history")[0] == 1
    client.delete("/api/auth/me")
    assert db.fetch_one("SELECT COUNT(*) FROM user_history")[0] == 0


def test_purge_expired_snapshots():
    from app import snapshots

    db.cache.execute("INSERT INTO deck_snapshots(hash,cards_json,combos_json,combo_count,game_changer_count,created_at) VALUES ('old','x','x',1,0,datetime('now','-8 days'))")
    db.cache.execute("INSERT INTO deck_snapshots(hash,cards_json,combos_json,combo_count,game_changer_count) VALUES ('new','x','x',1,0)")
    snapshots.purge_expired()
    assert [r[0] for r in db.cache.fetch_all("SELECT hash FROM deck_snapshots")] == ["new"]


def test_moxfield_failures_map_to_502(client, monkeypatch):
    from app.sources.moxfield import api as mox

    class R:
        status_code, ok = 429, False

    monkeypatch.setattr(mox.requests, "get", lambda *a, **k: R())
    monkeypatch.setattr(mox, "_throttle", lambda: None)
    assert client.get("/api/deck/moxfield/abc").status_code == 502


def test_index_rejects_bad_usernames(client):
    assert client.post("/api/user/moxfield/x%3Fy/index").status_code == 404


def test_power_sort_orders_by_bracket_then_game_changers(client, monkeypatch):
    from types import SimpleNamespace as NS

    from app.models.moxfield import MoxfieldDeck, MoxfieldUserSearchParams
    from app.sources.moxfield import api as mox

    def deck(i, bracket):
        return MoxfieldDeck.model_construct(public_id=f"d{i}", name=f"d{i}", bracket=bracket, auto_bracket=None, combo_count=None, game_changer_count=None)

    decks = [deck(1, 3), deck(2, 3), deck(3, 4), deck(4, 2)]
    for i, gc in ((1, 1), (2, 3), (3, 0), (4, 0)):
        db.cache.execute(
            "INSERT INTO deck_meta(source,deck_id,card_hash,combo_count,game_changer_count) "
            "VALUES ('moxfield',?,?,1,?)",
            (f"d{i}", "a" * 64, gc),
        )
    monkeypatch.setattr(mox, "_fetch_decks_cached", lambda p, m: (decks, 4))
    params = MoxfieldUserSearchParams(authorUserNames=["x"], sortType="power")
    out = mox.get_moxfield_user_decks_sorted(params, {"id": 1})
    assert [d.public_id for d in out.data] == ["d3", "d2", "d1", "d4"]
