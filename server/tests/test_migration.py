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


def test_settings_column_is_added_to_existing_users(tmp_path, monkeypatch):
    db.main.reset()
    monkeypatch.setattr(db, "LOCAL_DB_PATH", tmp_path / "old.sqlite")
    migrations = db.main.migrations
    monkeypatch.setattr(db.main, "migrations", migrations[:2])
    db.main.init_schema()
    db.execute("INSERT INTO users(discord_id, username) VALUES ('1', 'u')")
    monkeypatch.setattr(db.main, "migrations", migrations)
    db.main.init_schema()
    assert db.fetch_all("SELECT username, settings_json FROM users") == [("u", None)]


def test_stored_combo_counts_are_corrected_for_the_format(tmp_path, monkeypatch):
    db.cache.reset()
    monkeypatch.setattr(db, "CACHE_DB_PATH", tmp_path / "old-cache.sqlite")
    migrations = db.cache.migrations
    monkeypatch.setattr(db.cache, "migrations", migrations[:6])
    db.cache.init_schema()
    combos = {"included": [{"legalities": {"commander": ok}} for ok in (True, False)] + [{}]}
    for hash, packed in (("h", db.pack_json(combos)), ("broken", "x")):
        db.cache.execute(
            "INSERT INTO deck_snapshots (hash, cards_json, combos_json, combo_count, "
            "game_changer_count) VALUES (?, 'x', ?, 3, 0)",
            (hash, packed),
        )
    for id, hash, format in (("edh", "h", "commander"), ("none", "h", None), ("bad", "broken", "commander")):
        db.cache.execute(
            "INSERT INTO deck_meta (source, deck_id, card_hash, combo_count) "
            "VALUES ('moxfield', ?, ?, 3)",
            (id, hash),
        )
        db.cache.execute(
            "INSERT INTO deck_cache (source, deck_id, hash, meta_json, cards_json) "
            "VALUES ('moxfield', ?, ?, ?, 'x')",
            (id, hash, db.pack_json({"format": format})),
        )
    monkeypatch.setattr(db.cache, "migrations", migrations)
    db.cache.init_schema()
    counts = dict(db.cache.fetch_all("SELECT deck_id, combo_count FROM deck_meta"))
    assert counts == {"edh": 2, "none": 3, "bad": 3}
