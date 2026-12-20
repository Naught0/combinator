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


def test_moxfield_failures_map_to_502(client, monkeypatch):
    from app.sources.moxfield import api as mox

    class R:
        status_code, ok = 429, False

    monkeypatch.setattr(mox.requests, "get", lambda *a, **k: R())
    monkeypatch.setattr(mox, "_throttle", lambda: None)
    assert client.get("/api/deck/moxfield/abc").status_code == 502


def test_index_rejects_bad_usernames(client):
    assert client.post("/api/user/moxfield/x%3Fy/index").status_code == 404


def test_bracket_sort_is_delegated_to_moxfield(client, monkeypatch):
    from app.routes import api as routes_api

    seen = {}

    def fake(req):
        from app.models.moxfield import UserDecksResponse

        seen["sort"] = req.sort_type
        return UserDecksResponse(pageNumber=1, pageSize=12, totalResults=0, totalPages=1, data=[])

    monkeypatch.setattr(routes_api, "get_moxfield_user_decks", fake)
    r = client.post("/api/user", json={"authorUserNames": ["x"], "sortType": "bracket"})
    assert r.status_code == 200
    assert seen["sort"] == "deckBracket"


def test_bracket_range_is_sent_to_moxfield():
    from app.models.moxfield import MoxfieldUserSearchParams

    p = MoxfieldUserSearchParams(authorUserNames=["x"], minBracket=3, maxBracket=3)
    out = p.model_dump(by_alias=True, exclude_none=True)
    assert out["minBracket"] == 3 and out["maxBracket"] == 3


def test_login_next_only_allows_same_site_paths(anon):
    from app.routes.auth import _safe_next

    assert _safe_next("/user/naught0?sortType=bracket") == "/user/naught0?sortType=bracket"
    for bad in ("https://evil.com", "//evil.com", "/\\evil.com", "evil", "/a\nb"):
        assert _safe_next(bad) == ""


def test_login_sets_next_cookie_only_for_safe_paths(anon):
    r = anon.get("/api/auth/discord/login?next=/user/x", follow_redirects=False)
    assert "oauth_next" in r.headers.get("set-cookie", "")
    r = anon.get("/api/auth/discord/login?next=https://evil.com", follow_redirects=False)
    assert "oauth_next" not in r.headers.get("set-cookie", "")


def test_my_index_reports_the_users_running_scan(client, user):
    import time

    assert client.get("/api/me/index").json() == {"running": False}
    now = int(time.time())
    db.cache.execute(
        "INSERT INTO deck_index_jobs (user_name, token, requested_by, status, total, done, failed, "
        "started_at, heartbeat, locked_until) VALUES ('bob','t',?, 'running', 23, 5, 0, ?, ?, ?)",
        (user["id"], now, now, now + 3600),
    )
    out = client.get("/api/me/index").json()
    assert out == {"running": True, "user_name": "bob", "total": 23, "done": 5, "failed": 0}


def test_my_index_needs_login(anon):
    assert anon.get("/api/me/index").status_code == 401


def test_combo_sort_uses_stored_catalog_without_asking_moxfield(client, monkeypatch):
    import time

    from app import catalog
    from app.models.moxfield import MoxfieldDeck
    from app.routes import api as routes_api
    from app.sources.moxfield import api as mox

    pct = {"white": 0, "blue": 0, "black": 0, "red": 0, "green": 0}
    user = {"userName": "bob", "displayName": "bob", "badges": []}

    def deck(i, fmt="commander"):
        return MoxfieldDeck.model_validate(
            {
                "id": f"id{i}", "name": f"d{i}", "hasPrimer": False, "format": fmt,
                "areCommentsEnabled": False, "visibility": "public", "publicUrl": f"https://moxfield.com/decks/d{i}",
                "publicId": f"d{i}", "likeCount": 0, "viewCount": 0, "commentCount": 0, "isLegal": True,
                "authorsCanEdit": False, "isShared": False, "mainCardIdIsCardFace": False,
                "mainCardIdIsBackFace": False, "createdByUser": user, "authors": [user],
                "createdAtUtc": "2026-01-01T00:00:00Z", "lastUpdatedAtUtc": "2026-01-01T00:00:00Z",
                "mainboardCount": 100, "sideboardCount": 0, "maybeboardCount": 0, "hubNames": [],
                "colors": [], "colorPercentages": pct, "colorIdentity": [], "colorIdentityPercentages": pct,
            }
        )

    for i, fmt in ((1, "commander"), (2, "commander"), (3, "modern")):
        catalog.upsert("bob", deck(i, fmt))
    for i, count in ((1, 2), (2, 9), (3, 5)):
        db.cache.execute(
            "INSERT INTO deck_meta(source,deck_id,card_hash,combo_count,game_changer_count) VALUES ('moxfield',?,?,?,0)",
            (f"d{i}", "a" * 64, count),
        )
    assert not catalog.has_catalog("bob")
    catalog.mark_complete("bob")
    assert catalog.has_catalog("bob")
    # a later scan running must not hide the stored list
    now = int(time.time())
    db.cache.execute(
        "INSERT INTO deck_index_jobs (user_name, token, requested_by, status, total, done, failed, started_at, heartbeat, locked_until) "
        "VALUES ('bob','t',1,'running',0,0,0,?,?,?)",
        (now, now, now + 3600),
    )

    def boom(*a, **k):
        raise AssertionError("Moxfield was asked")

    monkeypatch.setattr(routes_api, "get_moxfield_user_decks", boom)
    monkeypatch.setattr(mox, "_fetch_decks_cached", boom)
    r = client.post("/api/user", json={"authorUserNames": ["bob"], "sortType": "combos", "sortDirection": "descending"})
    assert [d["publicId"] for d in r.json()["data"]] == ["d2", "d3", "d1"]
    r = client.post("/api/user", json={"authorUserNames": ["bob"], "sortType": "combos", "fmt": "commander"})
    assert [d["publicId"] for d in r.json()["data"]] == ["d2", "d1"]


def test_v3_deck_parsing_keeps_card_set_and_commander_only_bracket():
    from app.sources.moxfield.api import deck_from_moxfield

    def entry(name):
        return {"quantity": 1, "card": {"name": name}}

    resp = {
        "name": "Neheb", "format": "commander", "bracket": None, "autoBracket": 4,
        "createdByUser": {"userName": "bob"}, "publicUrl": "https://moxfield.com/decks/x",
        "main": {"name": "Neheb, the Eternal", "colors": ["R"]},
        "boards": {
            "mainboard": {"cards": {"a": entry("Mountain"), "b": entry("Lightning Bolt")}},
            "sideboard": {"cards": {"c": entry("Pyroblast")}},
            "maybeboard": {"cards": {"d": entry("Not Included")}},
        },
    }
    deck = deck_from_moxfield("x", resp)
    assert set(deck.cards) == {"Neheb, the Eternal", "Mountain", "Lightning Bolt", "Pyroblast"}

    # partners: the second commander is only on the commanders board
    resp["boards"]["commanders"] = {"cards": {"p1": entry("Neheb, the Eternal"), "p2": entry("Tymna the Weaver")}}
    resp["boards"]["companions"] = {"cards": {"k": entry("Lurrus of the Dream-Den")}}
    cards = set(deck_from_moxfield("x", resp).cards)
    assert {"Tymna the Weaver", "Lurrus of the Dream-Den"} <= cards
    assert "Not Included" not in cards
    assert deck.meta.colors == ["r"] and deck.meta.bracket == 4
    resp["format"] = "modern"
    assert deck_from_moxfield("x", resp).meta.bracket is None



def test_user_list_is_served_stored_first_and_live_refreshes_it(anon, monkeypatch):
    from app.models.moxfield import UserDecksResponse
    from app.routes import api as routes_api

    calls = []

    def fake(req):
        calls.append(1)
        return UserDecksResponse(pageNumber=1, pageSize=12, totalResults=len(calls), totalPages=1, data=[])

    monkeypatch.setattr(routes_api, "get_moxfield_user_decks", fake)
    body = {"authorUserNames": ["Bob"]}
    first = anon.post("/api/user", json=body).json()
    assert first["totalResults"] == 1 and "cachedAt" not in first and len(calls) == 1

    again = anon.post("/api/user", json=body).json()
    assert again["totalResults"] == 1 and again["cachedAt"] and len(calls) == 1

    live = anon.post("/api/user?live=1", json=body).json()
    assert live["totalResults"] == 2 and "cachedAt" not in live and len(calls) == 2
    assert anon.post("/api/user", json=body).json()["totalResults"] == 2


def test_known_user_exists_without_asking_moxfield(anon, monkeypatch):
    from app.routes import api as routes_api

    def boom(*a, **k):
        raise AssertionError("Moxfield was asked")

    db.cache.execute(
        "INSERT INTO user_list_cache (cache_key, owner, response_json) VALUES ('k', 'bob', ?)",
        (db.pack_json({}),),
    )
    monkeypatch.setattr(routes_api, "moxfield_user_exists", boom)
    assert anon.head("/api/user/moxfield/Bob/exists").status_code == 204


def test_user_list_carries_combo_counts_under_any_sort(anon, monkeypatch):
    from app.models.moxfield import UserDecksResponse
    from app.routes import api as routes_api
    from tests.test_catalog import deck

    db.cache.execute(
        "INSERT INTO deck_meta(source, deck_id, combo_count) VALUES ('moxfield', 'd1', 4)"
    )
    monkeypatch.setattr(
        routes_api,
        "get_moxfield_user_decks",
        lambda req: UserDecksResponse(
            pageNumber=1, pageSize=12, totalResults=2, totalPages=1, data=[deck(1), deck(2)]
        ),
    )
    body = {"authorUserNames": ["Bob"], "sortType": "updated"}
    for _ in range(2):  # live from Moxfield, then from the stored copy
        counts = {d["publicId"]: d["combo_count"] for d in anon.post("/api/user", json=body).json()["data"]}
        assert counts == {"d1": 4, "d2": None}
