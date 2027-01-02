import time
import types

import pytest

from app import db, indexing, refresh
from app.sources.moxfield import api


@pytest.fixture
def feed(monkeypatch):
    state = types.SimpleNamespace(decks={}, requests=[], fail=False)
    for n in range(150):
        state.decks[f"d{n}"] = f"2024-01-01T00:{n // 60:02d}:{n % 60:02d}.{n % 7 + 1}Z"

    def fake(params):
        if state.fail:
            raise RuntimeError("boom")
        state.requests.append(params.page_number)
        items = sorted(state.decks.items(), key=lambda kv: kv[1], reverse=True)
        page = items[(params.page_number - 1) * 100 : params.page_number * 100]
        return types.SimpleNamespace(
            data=[types.SimpleNamespace(public_id=i, last_updated_at_utc=t) for i, t in page],
            total_pages=max(1, -(-len(items) // 100)),
            total_results=len(items),
        )

    monkeypatch.setattr(api, "get_moxfield_user_decks", fake)
    return state


def reset_cooldown():
    db.cache.execute("UPDATE user_refresh SET checked_at = 0")


def test_refresh_flow(feed):
    r = refresh.refresh_user("bob")
    assert r["checked"] and r["new"] == 150 and r["changed"] == 0
    assert feed.requests == [1, 2]
    assert indexing.pending_count("bob") == 150

    r = refresh.refresh_user("bob")
    assert r["checked"] is False and 0 < r["retry_after"] <= refresh.REFRESH_COOLDOWN_S

    # pretend indexing completed
    db.cache.execute("UPDATE deck_meta SET card_hash = ?, combo_count = 1", ("a" * 64,))
    db.cache.execute(
        "INSERT INTO deck_cache (source, deck_id, hash, meta_json, cards_json) "
        "SELECT source, deck_id, card_hash, '{}', '[]' FROM deck_meta"
    )
    now = int(time.time())
    db.cache.execute(
        "INSERT INTO deck_index_jobs(user_name, token, requested_by, status, total, done, "
        "started_at, heartbeat, locked_until) VALUES ('bob','t',1,'done',150,150,?,?,?)",
        (now, now, now + 3600),
    )
    assert indexing.is_fully_indexed("bob")

    reset_cooldown()
    feed.requests.clear()
    r = refresh.refresh_user("bob")
    assert (r["changed"], r["new"]) == (0, 0)
    assert feed.requests == [1]  # stops at first current deck

    feed.decks["d5"] = "2024-06-01T00:00:00.5Z"
    reset_cooldown()
    feed.requests.clear()
    r = refresh.refresh_user("bob")
    assert (r["changed"], r["new"]) == (1, 0)
    assert feed.requests == [1]
    assert indexing.pending_count("bob") == 1
    assert not indexing.is_fully_indexed("bob")
    assert db.cache.fetch_one("SELECT locked_until FROM deck_index_jobs")[0] == 0


def test_failure_releases_cooldown(feed):
    refresh.refresh_user("bob")
    reset_cooldown()
    feed.fail = True
    with pytest.raises(RuntimeError):
        refresh.refresh_user("bob")
    assert db.cache.fetch_one("SELECT checked_at FROM user_refresh")[0] == 0
    feed.fail = False
    assert refresh.refresh_user("bob")["checked"]


def test_refresh_route_requires_auth(anon, feed):
    assert anon.post("/api/user/moxfield/bob/refresh").status_code == 401


def test_refresh_route(client, feed):
    r = client.post("/api/user/moxfield/Bob/refresh")
    assert r.status_code == 200 and r.json()["new"] == 150
