from app import db


def test_legacy_cleanup_and_idempotent(tmp_path, monkeypatch):
    db._reset() if db._conn is not None else None
    monkeypatch.setattr(db, "LOCAL_DB_PATH", tmp_path / "legacy.sqlite")
    db._conn = None
    db.execute(
        "CREATE TABLE deck_meta (source TEXT NOT NULL, deck_id TEXT NOT NULL, card_hash TEXT, "
        "combo_count INTEGER, bracket INTEGER, game_changer_count INTEGER, "
        "updated_at TEXT NOT NULL DEFAULT (datetime('now')), deck_json TEXT, combos_json TEXT, "
        "deck_name TEXT, PRIMARY KEY (source, deck_id))"
    )
    db.execute("INSERT INTO deck_meta(source,deck_id,card_hash,combos_json) VALUES('moxfield','a','abc','x')")
    db.execute("INSERT INTO deck_meta(source,deck_id,card_hash) VALUES('moxfield','b',?)", ("f" * 64,))
    db.execute("INSERT INTO deck_meta(source,deck_id) VALUES('moxfield','c')")

    db.init_schema()
    db.init_schema()

    ids = {r[0] for r in db.fetch_all("SELECT deck_id FROM deck_meta")}
    assert ids == {"b", "c"} or ids == {"b"}
    cols = {r[1] for r in db.fetch_all("PRAGMA table_info(deck_meta)")}
    assert "combos_json" not in cols
    assert {"source_updated_at", "owner"} <= cols
    assert "bracket" not in cols
    assert "index_error_at" in cols


def test_schema_version_tracks_migrations_and_is_idempotent():
    assert db.fetch_one("SELECT MAX(v) FROM schema_version")[0] == len(db.MIGRATIONS)
    db.init_schema()
    versions = [r[0] for r in db.fetch_all("SELECT v FROM schema_version ORDER BY v")]
    assert versions == list(range(1, len(db.MIGRATIONS) + 1))


def test_new_migration_runs_once(monkeypatch):
    ran = []

    def m3():
        ran.append(1)
        db.execute("CREATE TABLE IF NOT EXISTS extra (x INTEGER)")

    monkeypatch.setattr(db, "MIGRATIONS", [*db.MIGRATIONS, m3])
    db.init_schema()
    db.init_schema()
    assert ran == [1]
    assert db.fetch_one("SELECT MAX(v) FROM schema_version")[0] == len(db.MIGRATIONS)


def test_indexes_exist():
    names = {r[1] for r in db.fetch_all("PRAGMA index_list(deck_meta)")}
    assert "idx_deck_meta_owner" in names
