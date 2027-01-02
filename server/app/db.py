import base64
import json
import threading
import zlib
from functools import lru_cache
from pathlib import Path
from typing import Any, Callable, Optional, TypeVar, overload

from pydantic import ConfigDict, TypeAdapter

from app import const
from app.legality import count_illegal, legal_count

T = TypeVar("T", bound=tuple)

IS_DEV = const.IS_DEV
LOCAL_DB_PATH = Path(__file__).resolve().parent.parent / "local.sqlite"
CACHE_DB_PATH = Path(const.CACHE_DB_PATH) if const.CACHE_DB_PATH else (
    Path(__file__).resolve().parent.parent / "cache.sqlite"
)


def _use_local() -> bool:
    return IS_DEV and not const.TURSO_DATABASE_URL


def _is_stale_stream(error: Exception) -> bool:
    # Turso drops idle streams, along with any uncommitted work, so the statement
    # never took effect and is safe to run again, even if it is a write.
    message = str(error).lower()
    return "stream not found" in message or "stream has expired" in message


@lru_cache(maxsize=None)
def _rows_adapter(row: Any) -> TypeAdapter:
    # errors give the row and column number, but not the value, which may be private
    return TypeAdapter(list[row], config=ConfigDict(hide_input_in_errors=True))


def _typed(rows: list, columns: list[str], row: Any) -> list:
    """Rows as `row`, raising if their values don't fit it."""
    fields = list(getattr(row, "_fields", columns))
    # Rows are matched by position, so catch a SELECT in a different order. Only a
    # mistake in the code can cause that, so dev and the tests are where to look.
    if IS_DEV and fields != columns:
        raise TypeError(f"{row.__name__} has fields {fields}, but the query returns {columns}")
    return _rows_adapter(row).validate_python(rows)


class Database:
    """One libsql connection behind a lock, with its own numbered migrations."""

    def __init__(self, connect: Callable[[], Any], migrations: list):
        self._connect_fn = connect
        self.migrations = migrations
        self._conn = None
        self._lock = threading.Lock()
        self.disabled = False

    def disable(self) -> None:
        self.disabled = True

    @property
    def available(self) -> bool:
        return not self.disabled

    def _connect(self):
        if self._conn is None:
            self._conn = self._connect_fn()
        return self._conn

    def reset(self) -> None:
        conn, self._conn = self._conn, None
        try:
            conn.close()
        except Exception:
            pass

    def _run(self, fn: Callable[[Any], Any]) -> Any:
        """Call fn with the connection, reconnecting once if its stream expired."""
        with self._lock:
            reused = self._conn is not None
            try:
                return fn(self._connect())
            except Exception as e:
                self.reset()
                if not (reused and _is_stale_stream(e)):
                    raise
            try:
                return fn(self._connect())
            except Exception:
                self.reset()
                raise

    def execute(self, sql: str, params: tuple = ()) -> None:
        def run(conn):
            conn.execute(sql, params)
            conn.commit()

        self._run(run)

    @overload
    def fetch_all(self, sql: str, params: tuple = ()) -> list[tuple[Any, ...]]: ...
    @overload
    def fetch_all(self, sql: str, params: tuple = (), *, row: type[T]) -> list[T]: ...
    def fetch_all(self, sql: str, params: tuple = (), *, row: Any = None) -> list:
        """Every row, typed and checked as `row`: a NamedTuple whose fields are the
        selected columns in order, or a plain tuple type such as tuple[int]."""

        def run(conn):
            cursor = conn.execute(sql, params)
            rows = list(cursor.fetchall())
            return rows, [c[0] for c in cursor.description or ()] if row else []

        rows, columns = self._run(run)
        return _typed(rows, columns, row) if row and rows else rows

    @overload
    def fetch_one(self, sql: str, params: tuple = ()) -> Optional[tuple[Any, ...]]: ...
    @overload
    def fetch_one(self, sql: str, params: tuple = (), *, row: type[T]) -> Optional[T]: ...
    def fetch_one(self, sql: str, params: tuple = (), *, row: Any = None) -> Any:
        """The first row, or None. See fetch_all for `row`."""
        rows = self.fetch_all(sql, params, row=row)
        return rows[0] if rows else None

    def ensure_column(self, table: str, column: str, decl: str) -> None:
        cols = {r[1] for r in self.fetch_all(f"PRAGMA table_info({table})")}
        if column not in cols:
            try:
                self.execute(f"ALTER TABLE {table} ADD COLUMN {column} {decl}")
            except Exception:
                if column not in {
                    r[1] for r in self.fetch_all(f"PRAGMA table_info({table})")
                }:
                    raise

    def drop_column(self, table: str, column: str) -> bool:
        cols = {r[1] for r in self.fetch_all(f"PRAGMA table_info({table})")}
        if column not in cols:
            return False
        self.execute(f"ALTER TABLE {table} DROP COLUMN {column}")
        return True

    def init_schema(self) -> None:
        self.execute("CREATE TABLE IF NOT EXISTS schema_version (v INTEGER PRIMARY KEY)")
        row = self.fetch_one("SELECT MAX(v) FROM schema_version")
        current = (row[0] if row else None) or 0
        for version, migrate in enumerate(self.migrations[current:], start=current + 1):
            migrate(self)
            self.execute("INSERT OR IGNORE INTO schema_version (v) VALUES (?)", (version,))


def _connect_main():
    import libsql

    if _use_local():
        return libsql.connect(str(LOCAL_DB_PATH))
    return libsql.connect(const.TURSO_DATABASE_URL, auth_token=const.TURSO_AUTH_TOKEN)


def _connect_cache():
    import libsql

    conn = libsql.connect(str(CACHE_DB_PATH))
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    return conn


def _main_m1(d: Database) -> None:
    d.execute(
        """CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            discord_id TEXT UNIQUE NOT NULL,
            username TEXT NOT NULL,
            avatar TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            deleted_at TEXT
        )"""
    )
    d.execute(
        """CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id),
            expires_at INTEGER NOT NULL
        )"""
    )
    d.execute(
        """CREATE TABLE IF NOT EXISTS user_history (
            user_id INTEGER NOT NULL REFERENCES users(id),
            kind TEXT NOT NULL,
            value TEXT NOT NULL,
            title TEXT,
            source TEXT,
            visited_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (user_id, kind, value)
        )"""
    )
    d.execute("CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)")
    d.execute("CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)")


def _main_m2(d: Database) -> None:
    # Links have the host's deck id; pasted lists (source 'paste') use their own
    # id and are the only rows with list_text and cards_json.
    d.execute(
        """CREATE TABLE IF NOT EXISTS saved_decks (
            id TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id),
            source TEXT NOT NULL,
            deck_id TEXT NOT NULL,
            name TEXT NOT NULL,
            author TEXT,
            url TEXT,
            format TEXT,
            bracket INTEGER,
            art TEXT,
            card_count INTEGER NOT NULL,
            hash TEXT NOT NULL,
            card_names TEXT NOT NULL,
            list_text TEXT,
            cards_json TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE (user_id, source, deck_id)
        )"""
    )


def _main_m3(d: Database) -> None:
    # Settings the user has changed, as JSON (see routes/settings.py)
    d.ensure_column("users", "settings_json", "TEXT")


def _cache_m1(d: Database) -> None:
    d.execute(
        """CREATE TABLE IF NOT EXISTS deck_meta (
            source TEXT NOT NULL,
            deck_id TEXT NOT NULL,
            card_hash TEXT,
            combo_count INTEGER,
            game_changer_count INTEGER,
            deck_name TEXT,
            source_updated_at TEXT,
            owner TEXT,
            index_error_at TEXT,
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (source, deck_id)
        )"""
    )
    d.execute("CREATE INDEX IF NOT EXISTS idx_deck_meta_owner ON deck_meta(source, owner)")
    d.execute(
        """CREATE TABLE IF NOT EXISTS user_refresh (
            user_name TEXT PRIMARY KEY,
            checked_at INTEGER NOT NULL
        )"""
    )
    d.execute(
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
    d.execute(
        """CREATE TABLE IF NOT EXISTS deck_snapshots (
            hash TEXT PRIMARY KEY,
            cards_json TEXT NOT NULL,
            combos_json TEXT NOT NULL,
            combo_count INTEGER NOT NULL,
            game_changer_count INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )"""
    )
    d.execute(
        """CREATE TABLE IF NOT EXISTS deck_cache (
            source TEXT NOT NULL,
            deck_id TEXT NOT NULL,
            hash TEXT NOT NULL,
            meta_json TEXT NOT NULL,
            cards_json TEXT NOT NULL,
            fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
            last_used_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (source, deck_id)
        )"""
    )
    d.execute("CREATE INDEX IF NOT EXISTS idx_deck_cache_fetched ON deck_cache(fetched_at)")
    d.execute("CREATE INDEX IF NOT EXISTS idx_deck_cache_used ON deck_cache(last_used_at)")


def _cache_m2(d: Database) -> None:
    # A user's deck list entries as Moxfield returned them, so lists and combo
    # sorting can be served from here instead of from Moxfield.
    d.execute(
        """CREATE TABLE IF NOT EXISTS user_decks (
            source TEXT NOT NULL,
            deck_id TEXT NOT NULL,
            owner TEXT NOT NULL,
            list_json TEXT NOT NULL,
            listed_at TEXT NOT NULL DEFAULT (datetime('now')),
            PRIMARY KEY (source, deck_id)
        )"""
    )
    d.execute("CREATE INDEX IF NOT EXISTS idx_user_decks_owner ON user_decks(source, owner)")


def _cache_m3(d: Database) -> None:
    # Set when a scan stored a user's complete deck list, so the stored list is
    # trusted even while a later scan runs.
    d.execute(
        """CREATE TABLE IF NOT EXISTS user_catalog (
            owner TEXT PRIMARY KEY,
            listed_at TEXT NOT NULL DEFAULT (datetime('now'))
        )"""
    )


def _cache_m4(d: Database) -> None:
    # Moxfield deck list responses, served first while a live copy is fetched.
    d.execute(
        """CREATE TABLE IF NOT EXISTS user_list_cache (
            cache_key TEXT PRIMARY KEY,
            owner TEXT NOT NULL,
            response_json TEXT NOT NULL,
            fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
        )"""
    )
    d.execute("CREATE INDEX IF NOT EXISTS idx_user_list_cache_owner ON user_list_cache(owner)")


def _cache_m5(d: Database) -> None:
    # Scans can cover every deck ("all") or only Commander decks ("commander").
    d.ensure_column("deck_index_jobs", "scope", "TEXT NOT NULL DEFAULT 'all'")
    d.ensure_column("user_catalog", "scope", "TEXT NOT NULL DEFAULT 'all'")


def _cache_m6(d: Database) -> None:
    # EDHREC data (docs/edhrec.md). `edhrec_pages` also records when the salt list
    # and article feed were last fetched; a row with no data is a page that doesn't exist.
    d.execute(
        """CREATE TABLE IF NOT EXISTS edhrec_pages (
            key TEXT PRIMARY KEY,
            data_json TEXT,
            etag TEXT,
            modified TEXT,
            fetched_at INTEGER NOT NULL
        )"""
    )
    d.execute(
        """CREATE TABLE IF NOT EXISTS edhrec_salt (
            card_key TEXT PRIMARY KEY,
            salt REAL NOT NULL,
            rank INTEGER NOT NULL
        )"""
    )
    d.execute(
        """CREATE TABLE IF NOT EXISTS edhrec_articles (
            url TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            author TEXT,
            excerpt TEXT,
            image TEXT,
            published_at TEXT NOT NULL
        )"""
    )
    d.execute(
        """CREATE TABLE IF NOT EXISTS edhrec_article_cards (
            url TEXT NOT NULL,
            card_key TEXT NOT NULL,
            PRIMARY KEY (card_key, url)
        )"""
    )
    # Request count per day, and until when requests are paused
    d.execute(
        """CREATE TABLE IF NOT EXISTS edhrec_state (
            key TEXT PRIMARY KEY,
            value INTEGER NOT NULL
        )"""
    )


def _cache_m7(d: Database) -> None:
    # How many of a snapshot's combos each format bans (see legality.py).
    # `combo_count` here is every combo; in deck_meta it's those legal in the
    # deck's format, as its page shows, so bring the counts stored so far in line.
    d.ensure_column("deck_snapshots", "illegal_json", "TEXT")
    for (hash,) in d.fetch_all("SELECT hash FROM deck_snapshots WHERE illegal_json IS NULL"):
        # One at a time: together they can be too big to hold
        row = d.fetch_one("SELECT combos_json FROM deck_snapshots WHERE hash = ?", (hash,))
        try:
            illegal = count_illegal(unpack_json(row[0]))
        except Exception:
            continue
        d.execute("UPDATE deck_snapshots SET illegal_json = ? WHERE hash = ?", (illegal, hash))
    decks = d.fetch_all(
        "SELECT m.source, m.deck_id, m.combo_count, s.combo_count, s.illegal_json, c.meta_json "
        "FROM deck_meta m JOIN deck_snapshots s ON s.hash = m.card_hash "
        "JOIN deck_cache c ON c.source = m.source AND c.deck_id = m.deck_id"
    )
    for source, deck_id, stored, total, illegal, meta_json in decks:
        try:
            count = legal_count(total, illegal, unpack_json(meta_json).get("format"))
        except Exception:
            continue
        if count != stored:
            d.execute(
                "UPDATE deck_meta SET combo_count = ? WHERE source = ? AND deck_id = ?",
                (count, source, deck_id),
            )


# Append only: a migration that has run on any database must never be edited.
MAIN_MIGRATIONS = [_main_m1, _main_m2, _main_m3]
CACHE_MIGRATIONS = [
    _cache_m1,
    _cache_m2,
    _cache_m3,
    _cache_m4,
    _cache_m5,
    _cache_m6,
    _cache_m7,
]

main = Database(_connect_main, MAIN_MIGRATIONS)
cache = Database(_connect_cache, CACHE_MIGRATIONS)


def is_configured() -> bool:
    if main.disabled:
        return False
    return _use_local() or bool(const.TURSO_DATABASE_URL and const.TURSO_AUTH_TOKEN)


def disable() -> None:
    main.disable()


def init_schema() -> None:
    main.init_schema()


def execute(sql: str, params: tuple = ()) -> None:
    main.execute(sql, params)


fetch_all = main.fetch_all
fetch_one = main.fetch_one


def pack_json(value: Any) -> str:
    raw = json.dumps(value, separators=(",", ":")).encode()
    return base64.b64encode(zlib.compress(raw)).decode("ascii")


def unpack_json(packed: str) -> Any:
    return json.loads(zlib.decompress(base64.b64decode(packed)))
