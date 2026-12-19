import types

import pytest

from app import db, indexing


@pytest.fixture
def fake(monkeypatch):
    built = []
    D = lambda i: types.SimpleNamespace(public_id=f"d{i}", last_updated_at_utc="2024-01-01T00:00:00Z")
    monkeypatch.setattr(indexing, "_list_decks", lambda n, fmt=None: ([D(i) for i in range(5)], True))

    def load(src, did):
        # the real load_deck keeps a stored copy of every deck it fetches
        db.cache.execute(
            "INSERT OR REPLACE INTO deck_cache (source, deck_id, hash, meta_json, cards_json) "
            "VALUES (?, ?, ?, '{}', '[]')",
            (src, did, "h" * 63 + did[1:]),
        )
        return types.SimpleNamespace(
            hash="h" * 63 + did[1:],
            meta=types.SimpleNamespace(name="n", model_dump=lambda mode=None: {"name": "n"}),
        )

    def link(source, deck_id, hash, counts, deck=None, source_updated_at=None, owner=None, fetched_at=None):
        db.cache.execute(
            "INSERT OR REPLACE INTO deck_meta(source,deck_id,card_hash,combo_count,owner) "
            "VALUES (?,?,?,?,?)",
            (source, deck_id, hash, counts[0], owner),
        )

    monkeypatch.setattr(indexing, "load_deck", load)
    monkeypatch.setattr(indexing, "build_snapshot", lambda d: built.append(d.hash) or (3, 1))
    monkeypatch.setattr(indexing, "link_deck_meta", link)
    return built


def test_lock_run_skip_cached_restart(fake, user):
    t1 = indexing.try_start("bob", 1)
    assert t1 and indexing.try_start("bob", 1) is None

    indexing._run("bob", t1)
    job = indexing.get_job("bob")
    assert (job["status"], job["done"], job["total"], job["failed"]) == ("done", 5, 5, 0)
    assert len(fake) == 5
    assert indexing.is_fully_indexed("bob")
    # no cooldown by default: a finished scan can be started again right away
    t3 = indexing.try_start("bob", 1)
    assert t3
    fake.clear()
    indexing._run("bob", t3)
    assert fake == []  # cached decks skipped


def test_stale_running_job_taken_over(fake, user):
    assert indexing.try_start("bob", 1)
    db.cache.execute("UPDATE deck_index_jobs SET heartbeat=0, locked_until=0 WHERE user_name='bob'")
    assert indexing.get_job("bob")["status"] == "failed"
    assert indexing.try_start("bob", 2)


def test_failed_deck_counted(fake, monkeypatch, user):
    def boom(d):
        raise RuntimeError("x")

    monkeypatch.setattr(indexing, "build_snapshot", boom)
    t = indexing.try_start("bob", 1)
    indexing._run("bob", t)
    job = indexing.get_job("bob")
    assert job["failed"] == 5 and job["status"] == "done"
    assert not indexing.is_fully_indexed("bob")


def test_crashed_job_taken_over_even_while_locked(fake, user):
    assert indexing.try_start("bob", 1)
    db.cache.execute("UPDATE deck_index_jobs SET heartbeat=0 WHERE user_name='bob'")  # lock still in the future
    assert indexing.try_start("bob", 2)


def test_unlock_frees_a_crashed_job(fake, user):
    assert indexing.try_start("bob", 1)
    db.cache.execute("UPDATE deck_index_jobs SET heartbeat=0 WHERE user_name='bob'")
    indexing.unlock("bob")
    assert db.cache.fetch_one("SELECT locked_until FROM deck_index_jobs")[0] == 0


def test_failed_decks_are_not_pending_forever(fake, monkeypatch, user):
    def boom(d):
        if d.hash.endswith("2"):
            raise RuntimeError("spellbook down")
        return (1, 0)

    monkeypatch.setattr(indexing, "build_snapshot", boom)
    token = indexing.try_start("bob", 1)
    indexing._run("bob", token)
    row = db.cache.fetch_one("SELECT index_error_at FROM deck_meta WHERE deck_id = 'd2'")
    assert row[0] is not None
    assert indexing.pending_count("bob") == 0


def test_removed_decks_are_forgotten_on_a_complete_listing(fake, user):
    db.cache.execute("INSERT INTO deck_meta(source, deck_id, owner) VALUES ('moxfield', 'gone', 'bob')")
    assert indexing.pending_count("bob") == 1
    token = indexing.try_start("bob", 1)
    indexing._run("bob", token)
    assert db.cache.fetch_one("SELECT 1 FROM deck_meta WHERE deck_id = 'gone'") is None
    assert indexing.pending_count("bob") == 0


def test_optional_cooldown_blocks_a_rescan(fake, user, monkeypatch):
    monkeypatch.setattr(indexing, "LOCK_SECONDS", 3600)
    t = indexing.try_start("bob", 1)
    indexing._run("bob", t)
    assert indexing.try_start("bob", 1) is None


def test_scans_are_limited_per_user_not_globally(client, client2, monkeypatch):
    from app.routes import indexing as routes_indexing

    monkeypatch.setattr(routes_indexing, "moxfield_user_exists", lambda name: True)
    monkeypatch.setattr(indexing, "start_in_background", lambda name, token: None)

    assert client.post("/api/user/moxfield/alice/index").status_code == 202
    second = client.post("/api/user/moxfield/carol/index")
    assert second.status_code == 429 and "already have a scan" in second.json()["detail"]
    # someone else's running scan doesn't block another user
    assert client2.post("/api/user/moxfield/dave/index").status_code == 202
    assert client2.post("/api/user/moxfield/erin/index").status_code == 429


def test_interrupted_scan_resumes_and_skips_finished_decks(fake, user, monkeypatch):
    t = indexing.try_start("bob", 1)
    indexing._run("bob", t)  # all 5 decks done and cached
    db.cache.execute("UPDATE deck_index_jobs SET status='running', done=2 WHERE user_name='bob'")
    fake.clear()

    started = []
    monkeypatch.setattr(indexing, "start_in_background", lambda name, token: started.append((name, token)))
    assert indexing.resume_interrupted() == ["bob"]
    name, token = started[0]
    assert token != t  # the old thread's token no longer writes

    indexing._run(name, token)
    job = indexing.get_job("bob")
    assert job["status"] == "done" and job["done"] == 5
    assert fake == []  # nothing fetched again


def test_decks_scanned_without_a_stored_copy_are_fetched_again(fake, user):
    # scans before decks were stored left combos but no copy for the deck page
    t = indexing.try_start("bob", 1)
    indexing._run("bob", t)
    db.cache.execute("DELETE FROM deck_cache WHERE deck_id IN ('d1', 'd3')")
    assert indexing.pending_count("bob") == 2
    assert indexing.is_fully_indexed("bob")  # combo counts are all there

    fake.clear()
    indexing._run("bob", indexing.try_start("bob", 1))
    assert sorted(fake) == ["h" * 63 + "1", "h" * 63 + "3"]
    assert indexing.pending_count("bob") == 0


def test_a_commander_scan_only_counts_commander_decks_as_pending(fake, user):
    # an earlier full scan left a draft deck with combos but no stored copy
    for deck_id, fmt in (("cmd", "commander"), ("draft", "none")):
        db.cache.execute(
            "INSERT INTO deck_meta(source, deck_id, card_hash, owner) "
            "VALUES ('moxfield', ?, 'x', 'bob')",
            (deck_id,),
        )
        db.cache.execute(
            "INSERT INTO user_decks(source, deck_id, owner, list_json) "
            "VALUES ('moxfield', ?, 'bob', json_object('format', ?))",
            (deck_id, fmt),
        )
    assert indexing.pending_count("bob") == 2
    assert indexing.pending_count("bob", "all") == 2
    assert indexing.pending_count("bob", "commander") == 1


def test_index_status_counts_pending_decks_for_the_viewed_format(client):
    db.cache.execute(
        "INSERT INTO deck_meta(source, deck_id, card_hash, owner) "
        "VALUES ('moxfield', 'draft', 'x', 'bob')"
    )
    db.cache.execute(
        "INSERT INTO user_decks(source, deck_id, owner, list_json) "
        "VALUES ('moxfield', 'draft', 'bob', json_object('format', 'none'))"
    )
    url = "/api/user/moxfield/bob/index"
    assert client.get(url, params={"fmt": "commander"}).json()["pending"] == 0
    assert client.get(url, params={"fmt": "any"}).json()["pending"] == 1
    assert client.get(url).json()["pending"] == 1
