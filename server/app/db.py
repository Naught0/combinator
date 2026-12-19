import base64
import json
import os
import threading
import zlib
from pathlib import Path
from typing import Any, Optional

from app import const

IS_DEV = const.IS_DEV
LOCAL_DB_PATH = Path(__file__).resolve().parent.parent / "local.sqlite"

_conn = None
_disabled = False
_lock = threading.Lock()


def _use_local() -> bool:
    return IS_DEV and not const.TURSO_DATABASE_URL


def disable() -> None:
    global _disabled
    _disabled = True


def is_configured() -> bool:
    if _disabled:
        return False
    return _use_local() or bool(const.TURSO_DATABASE_URL and const.TURSO_AUTH_TOKEN)


def _connect():
    global _conn
    if _conn is None:
        import libsql

        if _use_local():
            _conn = libsql.connect(str(LOCAL_DB_PATH))
        else:
            _conn = libsql.connect(
                const.TURSO_DATABASE_URL, auth_token=const.TURSO_AUTH_TOKEN
            )
    return _conn


def _reset() -> None:
    global _conn
    conn, _conn = _conn, None
    try:
        conn.close()
    except Exception:
        pass


def execute(sql: str, params: tuple = ()) -> None:
    with _lock:
        try:
            conn = _connect()
            conn.execute(sql, params)
            conn.commit()
        except Exception:
            _reset()
            raise


def fetch_all(sql: str, params: tuple = ()) -> list[tuple]:
    with _lock:
        try:
            return list(_connect().execute(sql, params).fetchall())
        except Exception:
            _reset()
            raise


def fetch_one(sql: str, params: tuple = ()) -> Optional[tuple[Any, ...]]:
    rows = fetch_all(sql, params)
    return rows[0] if rows else None


def pack_json(value: Any) -> str:
    raw = json.dumps(value, separators=(",", ":")).encode()
    return base64.b64encode(zlib.compress(raw)).decode("ascii")


def unpack_json(packed: str) -> Any:
    return json.loads(zlib.decompress(base64.b64decode(packed)))


def ensure_column(table: str, column: str, decl: str) -> None:
    cols = {r[1] for r in fetch_all(f"PRAGMA table_info({table})")}
    if column not in cols:
        try:
            execute(f"ALTER TABLE {table} ADD COLUMN {column} {decl}")
        except Exception:
            if column not in {r[1] for r in fetch_all(f"PRAGMA table_info({table})")}:
                raise


def drop_column(table: str, column: str) -> bool:
    cols = {r[1] for r in fetch_all(f"PRAGMA table_info({table})")}
    if column not in cols:
        return False
    execute(f"ALTER TABLE {table} DROP COLUMN {column}")
    return True


def _m1_baseline() -> None:
    statements = [
        """CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            discord_id TEXT UNIQUE NOT NULL,
            username TEXT NOT NULL,
            avatar TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )""",
        """CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id),
            expires_at INTEGER NOT NULL
        )""",
        """CREATE TABLE IF NOT EXISTS deck_meta (
            source TEXT NOT NULL,
            deck_id TEXT NOT NULL,
            card_hash TEXT,
            combo_count INTEGER,
            bracket INTEGER,
            game_changer_count INTEGER,
            deck_name TEXT,
            deck_json TEXT,
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (source, deck_id)
        )""",
        """CREATE TABLE IF NOT EXISTS user_history (
            user_id INTEGER NOT NULL REFERENCES users(id),
            kind TEXT NOT NULL,
            value TEXT NOT NULL,
            title TEXT,
            source TEXT,
            visited_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (user_id, kind, value)
        )""",
    ]
    for stmt in statements:
        execute(stmt)
    ensure_column("users", "deleted_at", "TEXT")
    ensure_column("deck_meta", "deck_json", "TEXT")
    ensure_column("deck_meta", "deck_name", "TEXT")
    ensure_column("deck_meta", "source_updated_at", "TEXT")
    ensure_column("deck_meta", "owner", "TEXT")
    execute(
        """CREATE TABLE IF NOT EXISTS user_refresh (
            user_name TEXT PRIMARY KEY,
            checked_at INTEGER NOT NULL
        )"""
    )
    if drop_column("deck_meta", "combos_json"):
        execute("DELETE FROM deck_meta WHERE length(card_hash) IS NOT 64")
    execute(
        """CREATE TABLE IF NOT EXISTS deck_index_jobs (
            user_name TEXT PRIMARY KEY,
            token TEXT NOT NULL,
            requested_by INTEGER NOT NULL,
            status TEXT NOT NULL,
            total INTEGER NOT NULL DEFAULT 0,
            done INTEGER NOT NULL DEFAULT 0,
            failed INTEGER NOT NULL DEFAULT 0,
            started_at INTEGER NOT NULL,
            heartbeat INTEGER NOT NULL,
            locked_until INTEGER NOT NULL
        )"""
    )
    execute(
        """CREATE TABLE IF NOT EXISTS deck_snapshots (
            hash TEXT PRIMARY KEY,
            cards_json TEXT NOT NULL,
            combos_json TEXT NOT NULL,
            combo_count INTEGER NOT NULL,
            game_changer_count INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )"""
    )


def _m2_extensibility() -> None:
    drop_column("deck_meta", "bracket")
    ensure_column("deck_meta", "index_error_at", "TEXT")
    execute("CREATE INDEX IF NOT EXISTS idx_deck_meta_owner ON deck_meta(source, owner)")
    execute("CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)")
    execute("CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)")


def _m3_deck_cache() -> None:
    execute(
        """CREATE TABLE IF NOT EXISTS deck_cache (
            source TEXT NOT NULL,
            deck_id TEXT NOT NULL,
            hash TEXT NOT NULL,
            meta_json TEXT NOT NULL,
            cards_json TEXT NOT NULL,
            fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (source, deck_id)
        )"""
    )
    execute("CREATE INDEX IF NOT EXISTS idx_deck_cache_fetched ON deck_cache(fetched_at)")


def _m4_deck_cache_lru() -> None:
    ensure_column("deck_cache", "last_used_at", "TEXT")
    execute("UPDATE deck_cache SET last_used_at = fetched_at WHERE last_used_at IS NULL")
    execute("CREATE INDEX IF NOT EXISTS idx_deck_cache_used ON deck_cache(last_used_at)")


# Append only: a migration that has run on any database must never be edited.
MIGRATIONS = [_m1_baseline, _m2_extensibility, _m3_deck_cache, _m4_deck_cache_lru]


def init_schema() -> None:
    execute("CREATE TABLE IF NOT EXISTS schema_version (v INTEGER PRIMARY KEY)")
    row = fetch_one("SELECT MAX(v) FROM schema_version")
    current = (row[0] if row else None) or 0
    for version, migrate in enumerate(MIGRATIONS[current:], start=current + 1):
        migrate()
        execute("INSERT OR IGNORE INTO schema_version (v) VALUES (?)", (version,))


SNAPSHOT_TTL = "-7 days"
