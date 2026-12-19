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
