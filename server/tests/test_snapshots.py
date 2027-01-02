import json
import pathlib
import time

import pytest

from app import db, snapshots
from app.deck_hash import card_hash, issue_token
from app.models.api import DeckResponse
from app.routes import decks_meta

# A raw Commander Spellbook response, trimmed to one combo per list
RAW = json.loads((pathlib.Path(__file__).parent / "spellbook_results.json").read_text())
NAMES = ["A", "B", "C"]
HASH = card_hash(NAMES)


def make_deck(source, deck_id):
    cards = [
        dict(id=str(i), name=n, image="", oracle_text="", type="", game_changer=n == "A")
        for i, n in enumerate(NAMES)
    ]
    return DeckResponse.model_validate(
        dict(
            source=source,
            id=deck_id,
            meta=dict(name="D", author="a", url="u", colors=[], format=None),
            cards=cards,
            hash=HASH,
            sig=issue_token(source, deck_id, HASH),
        )
    )


@pytest.fixture
def combos_calls(monkeypatch):
    calls = []
    monkeypatch.setattr(decks_meta, "load_deck", make_deck)
    monkeypatch.setattr(
        snapshots,
        "fetch_combos",
        lambda p: calls.append(p) or RAW,
    )
    return calls


def post(c, deck_id, sig, source="moxfield"):
    return c.post(f"/api/deck/{source}/{deck_id}/meta", json={"sig": sig})


def test_snapshot_then_cached(client, combos_calls):
    sig = issue_token("moxfield", "x", HASH)
    r = post(client, "x", sig)
    assert r.status_code == 200
    assert r.json() == {"combo_count": 1, "game_changer_count": 1, "hash": HASH, "cached": False}
    r = post(client, "x", sig)
    assert r.json()["cached"] is True
    assert len(combos_calls) == 1
    row = db.cache.fetch_one("SELECT card_hash, combo_count, deck_name FROM deck_meta")
    assert row[0] == HASH and row[1] == 1 and row[2] is not None


def with_combos(monkeypatch, *commander_legal):
    """Have Commander Spellbook find a combo for each, legal in Commander or not"""
    combo = RAW["included"][0]
    included = [
        {**combo, "id": str(i), "legalities": {"commander": legal, "pauperCommander": False}}
        for i, legal in enumerate(commander_legal)
    ]
    monkeypatch.setattr(
        snapshots, "fetch_combos", lambda p: {"included": included, "almostIncluded": []}
    )


def deck_in(format):
    def load(source, deck_id):
        deck = make_deck(source, deck_id)
        deck.meta.format = format
        return deck

    return load


@pytest.mark.parametrize(
    "format, count", [("commander", 2), ("pauper_commander", 0), ("modern", 3), (None, 3)]
)
def test_counts_only_combos_legal_in_the_format(client, monkeypatch, format, count):
    from app import deck_cache

    with_combos(monkeypatch, True, False, True)
    load = deck_in(format)
    monkeypatch.setattr(decks_meta, "load_deck", load)
    # once computed, then once from the stored snapshot and deck
    for deck_id in ("x", "y"):
        deck_cache.store(load("moxfield", deck_id))
        r = post(client, deck_id, issue_token("moxfield", deck_id, HASH))
        assert r.json()["combo_count"] == count
    assert db.cache.fetch_all("SELECT combo_count FROM deck_meta") == [(count,), (count,)]
    # every combo is still served; the page leaves out the illegal ones itself
    assert len(client.get(f"/api/combos/{HASH}").json()["included"]) == 3
    summary = client.get("/api/deck/moxfield/x/link-preview").json()["description"]
    assert summary.endswith(f"{count or 'No'} combos")


def test_forged_and_other_deck_rejected(client, combos_calls):
    sig = issue_token("moxfield", "x", HASH)
    assert post(client, "x", "bogus").status_code == 400
    assert post(client, "y", sig).status_code == 400
    assert post(client, "x", sig, source="archidekt").status_code == 400


def test_stale_token_409(client, combos_calls):
    fake = issue_token("moxfield", "x", "f" * 64)
    assert post(client, "x", fake).status_code == 409


def test_anonymous_rejected(anon, combos_calls):
    assert post(anon, "x", issue_token("moxfield", "x", HASH)).status_code == 401


def test_get_combos(client, combos_calls):
    post(client, "x", issue_token("moxfield", "x", HASH))
    r = client.get(f"/api/combos/{HASH}")
    assert r.status_code == 200
    combo = r.json()["included"][0]
    # shaped like POST /api/combo: merged prerequisites, raw halves left out
    raw = RAW["included"][0]
    assert combo["otherPrerequisites"] == "\n".join(
        filter(None, (raw["notablePrerequisites"], raw["easyPrerequisites"]))
    )
    assert "notablePrerequisites" not in combo and combo["description"] == raw["description"]
    assert client.get("/api/combos/" + "0" * 64).status_code == 404
    assert client.get("/api/combos/zz").status_code == 404


def test_replay_of_old_token_409_and_old_snapshot_still_served(client, combos_calls):
    old = issue_token("moxfield", "x", HASH)
    assert post(client, "x", old).status_code == 200

    newhash = "e" * 64
    db.cache.execute(
        "INSERT INTO deck_snapshots(hash,cards_json,combos_json,combo_count,game_changer_count) "
        "VALUES (?,?,?,?,?)",
        (newhash, db.pack_json([]), db.pack_json({"included": []}), 0, 0),
    )
    time.sleep(1.1)  # token timestamps and updated_at have 1s resolution
    assert post(client, "x", issue_token("moxfield", "x", newhash)).status_code == 200
    assert post(client, "x", old).status_code == 409

    db.cache.execute(
        "UPDATE deck_snapshots SET created_at = datetime('now','-8 days') WHERE hash=?",
        (HASH,),
    )
    assert client.get(f"/api/combos/{HASH}").status_code == 200


def test_anonymous_view_caches_deck_for_everyone(anon, monkeypatch):
    import types

    from app.routes import api

    deck = make_deck("moxfield", "d1")
    deck = types.SimpleNamespace(
        source="moxfield",
        id="d1",
        hash=HASH,
        meta=deck.meta,
        cards=[c.model_dump() for c in deck.cards],
    )
    monkeypatch.setattr(api, "get_deck", lambda s, i: deck)
    assert anon.get("/api/deck/moxfield/d1/cached").status_code == 404
    from app import deck_cache

    deck_cache.store(deck)
    body = anon.get("/api/deck/moxfield/d1/cached").json()
    assert body["hash"] == HASH and body["meta"]["name"] == "D"
    assert [c["name"] for c in body["cards"]] == NAMES
    assert "sig" not in body
    db.cache.execute("UPDATE deck_cache SET fetched_at = datetime('now','-400 days')")
    assert anon.get("/api/deck/moxfield/d1/cached").status_code == 200


def test_read_deck_route_stores_cache(anon, monkeypatch):
    from app.routes import api

    monkeypatch.setattr(api, "get_deck", make_deck)
    assert anon.get("/api/deck/moxfield/d9").status_code == 200
    assert anon.get("/api/deck/moxfield/d9/cached").json()["hash"] == HASH


def test_server_fetch_keeps_the_deck(anon, monkeypatch):
    # scans and change checks fetch through load_deck; the deck page can then
    # paint from the stored copy
    monkeypatch.setattr(snapshots, "get_deck", make_deck)
    snapshots.load_deck("moxfield", "s0")
    assert anon.get("/api/deck/moxfield/s0/cached").json()["hash"] == HASH


def test_deck_cache_evicts_least_recently_used(monkeypatch):
    from app import deck_cache

    monkeypatch.setattr(deck_cache, "MAX_ROWS", 5)
    monkeypatch.setattr(deck_cache, "EVICT_TO", 3)
    for i in range(5):
        db.cache.execute(
            "INSERT INTO deck_cache(source,deck_id,hash,meta_json,cards_json,last_used_at) "
            "VALUES ('moxfield',?,?,?,?,datetime('now', ?))",
            (f"d{i}", HASH, "x", "x", f"-{10 - i} minutes"),
        )
    db.cache.execute("UPDATE deck_cache SET last_used_at = datetime('now') WHERE deck_id = 'd0'")
    deck_cache.store(make_deck("moxfield", "new"))
    kept = {r[0] for r in db.cache.fetch_all("SELECT deck_id FROM deck_cache")}
    assert len(kept) == 3
    assert {"d0", "new"} <= kept


def test_vanished_deck_is_dropped_from_cache(anon, monkeypatch):
    from app import deck_cache
    from app.routes import api
    from app.sources.moxfield.api import MoxfieldNotFoundError

    deck_cache.store(make_deck("moxfield", "gone"))
    assert anon.get("/api/deck/moxfield/gone/cached").status_code == 200

    def boom(s, i):
        raise MoxfieldNotFoundError("x")

    monkeypatch.setattr(api, "get_deck", boom)
    assert anon.get("/api/deck/moxfield/gone").status_code == 404
    assert anon.get("/api/deck/moxfield/gone/cached").status_code == 404


def test_upstream_outage_keeps_cached_deck(anon, monkeypatch):
    from app import deck_cache
    from app.routes import api
    from app.sources.moxfield.api import MoxfieldError

    deck_cache.store(make_deck("moxfield", "d5"))

    def boom(s, i):
        raise MoxfieldError("429")

    monkeypatch.setattr(api, "get_deck", boom)
    assert anon.get("/api/deck/moxfield/d5").status_code == 502
    assert anon.get("/api/deck/moxfield/d5/cached").status_code == 200


def test_cache_reads_do_not_write_every_time():
    from app import deck_cache

    deck_cache.store(make_deck("moxfield", "d6"))
    db.cache.execute("UPDATE deck_cache SET last_used_at = '2000-01-01 00:00:00'")
    deck_cache.load("moxfield", "d6")
    first = db.cache.fetch_one("SELECT last_used_at FROM deck_cache")[0]
    assert first > "2000-01-01 00:00:00"
    deck_cache.load("moxfield", "d6")
    assert db.cache.fetch_one("SELECT last_used_at FROM deck_cache")[0] == first


def test_manual_refresh_recomputes_and_has_cooldown(client, anon, combos_calls, monkeypatch):
    assert anon.post("/api/deck/moxfield/d7/refresh").status_code == 401
    assert client.post("/api/deck/moxfield/d7/refresh").status_code == 200
    assert len(combos_calls) == 1
    assert anon.get("/api/deck/moxfield/d7/cached").status_code == 200
    again = client.post("/api/deck/moxfield/d7/refresh")
    assert again.status_code == 429 and int(again.headers["retry-after"]) > 0
    assert len(combos_calls) == 1


def test_failed_manual_refresh_does_not_burn_the_cooldown(client, monkeypatch):
    from app.sources.moxfield.api import MoxfieldError

    def boom(s, i):
        raise MoxfieldError("down")

    monkeypatch.setattr(decks_meta, "load_deck", boom)
    assert client.post("/api/deck/moxfield/d8/refresh").status_code == 502
    monkeypatch.setattr(decks_meta, "load_deck", make_deck)
    monkeypatch.setattr(snapshots, "fetch_combos", lambda p: {"included": [], "almostIncluded": []})
    assert client.post("/api/deck/moxfield/d8/refresh").status_code == 200


def test_manual_refresh_uses_the_bulk_bucket(client, monkeypatch):
    from app.sources.moxfield import limiter

    seen = []

    def load(source, deck_id):
        seen.append(limiter._current.get() is limiter.bulk)
        return make_deck(source, deck_id)

    monkeypatch.setattr(decks_meta, "load_deck", load)
    monkeypatch.setattr(snapshots, "fetch_combos", lambda p: {"included": [], "almostIncluded": []})
    assert client.post("/api/deck/moxfield/d9/refresh").status_code == 200
    assert seen == [True]
