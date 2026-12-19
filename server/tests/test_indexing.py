import types

import pytest

from app import db, indexing


@pytest.fixture
def fake(monkeypatch):
    built = []
    D = lambda i: types.SimpleNamespace(public_id=f"d{i}", last_updated_at_utc="2024-01-01T00:00:00Z")
    monkeypatch.setattr(indexing, "_list_decks", lambda n: ([D(i) for i in range(5)], True))

    def load(src, did):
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
    assert indexing.try_start("bob", 1) is None  # still locked after finishing

    db.cache.execute("UPDATE deck_index_jobs SET locked_until = 0 WHERE user_name='bob'")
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
