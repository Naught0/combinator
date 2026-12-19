from app import db


def test_both_databases_are_versioned_and_idempotent():
    for database in (db.main, db.cache):
        database.init_schema()
        versions = [r[0] for r in database.fetch_all("SELECT v FROM schema_version ORDER BY v")]
        assert versions == list(range(1, len(database.migrations) + 1))


def test_new_migration_runs_once(monkeypatch):
    ran = []

    def extra(d):
        ran.append(1)
        d.execute("CREATE TABLE IF NOT EXISTS extra (x INTEGER)")

    monkeypatch.setattr(db.cache, "migrations", [*db.cache.migrations, extra])
    db.cache.init_schema()
    db.cache.init_schema()
    assert ran == [1]
    assert db.cache.fetch_one("SELECT MAX(v) FROM schema_version")[0] == len(db.cache.migrations)


def test_tables_live_in_the_right_database():
    main = {r[0] for r in db.main.fetch_all("SELECT name FROM sqlite_master WHERE type='table'")}
    cache = {r[0] for r in db.cache.fetch_all("SELECT name FROM sqlite_master WHERE type='table'")}
    assert {"users", "sessions", "user_history"} <= main
    assert not main & {"deck_meta", "deck_snapshots", "deck_cache", "deck_index_jobs"}
    assert {"deck_meta", "deck_snapshots", "deck_cache", "deck_index_jobs", "user_refresh"} <= cache
    assert not cache & {"users", "sessions", "user_history"}


def test_indexes_exist():
    names = {r[1] for r in db.cache.fetch_all("PRAGMA index_list(deck_meta)")}
    assert "idx_deck_meta_owner" in names
