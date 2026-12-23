import os
import tempfile
import time
from pathlib import Path

os.environ.update(
    ENV="dev",
    TURSO_DATABASE_URL="",
    TURSO_AUTH_TOKEN="",
    SESSION_SECRET="s" * 40,
    MOXFIELD_USER_AGENT="x",
)

import pytest  # noqa: E402

from app import db  # noqa: E402

# Import-time init_schema in app.app must not touch the real local.sqlite.
_import_dir = Path(tempfile.mkdtemp(prefix="combinator-import-"))
db.LOCAL_DB_PATH = _import_dir / "import.sqlite"
db.CACHE_DB_PATH = _import_dir / "import-cache.sqlite"

from fastapi.testclient import TestClient  # noqa: E402

from app import auth  # noqa: E402
from app.app import app as fastapi_app  # noqa: E402


@pytest.fixture(autouse=True)
def fresh_state(tmp_path, monkeypatch):
    """Fresh sqlite DB and reset in-memory globals for every test."""
    from app import edhrec, indexing
    from app.routes import decks_meta
    from app.sources.edhrec import client as edhrec_client
    from app.sources.moxfield import api, limiter

    for database in (db.main, db.cache):
        database.reset()
        database.disabled = False
    monkeypatch.setattr(db, "LOCAL_DB_PATH", tmp_path / "test.sqlite")
    monkeypatch.setattr(db, "CACHE_DB_PATH", tmp_path / "cache.sqlite")
    db.main.execute("PRAGMA synchronous=OFF")
    db.cache.execute("PRAGMA synchronous=OFF")
    db.main.init_schema()
    db.cache.init_schema()

    decks_meta._recent.clear()
    decks_meta._refreshed_at.clear()
    api._deck_list_cache.clear()
    limiter.interactive.reset()
    limiter.bulk.reset()

    def no_edhrec(url, **_):
        raise AssertionError(f"A test tried to reach EDHREC: {url}")

    monkeypatch.setattr(edhrec_client.requests, "get", no_edhrec)
    monkeypatch.setattr(edhrec_client, "SECONDS_BETWEEN_REQUESTS", 0)
    edhrec._running.clear()
    monkeypatch.setattr(indexing, "SECONDS_BETWEEN_DECKS", 0.001)
    yield
    db.main.reset()
    db.cache.reset()


def make_user(discord_id: str = "1", username: str = "u") -> tuple[int, str]:
    """Insert a user plus a live session; returns (user_id, signed cookie)."""
    db.execute(
        "INSERT INTO users(discord_id, username) VALUES (?, ?)", (discord_id, username)
    )
    uid = db.fetch_one("SELECT id FROM users WHERE discord_id = ?", (discord_id,))[0]
    sid = f"sid-{discord_id}"
    db.execute(
        "INSERT INTO sessions(id, user_id, expires_at) VALUES (?, ?, ?)",
        (sid, uid, int(time.time()) + 3600),
    )
    return uid, auth.serializer().dumps(sid)


@pytest.fixture
def user():
    uid, cookie = make_user("1", "u")
    return {"id": uid, "cookie": cookie}


@pytest.fixture
def user2():
    uid, cookie = make_user("2", "u2")
    return {"id": uid, "cookie": cookie}


@pytest.fixture
def anon():
    return TestClient(fastapi_app)


@pytest.fixture
def client(user):
    c = TestClient(fastapi_app)
    c.cookies.set("session", user["cookie"])
    return c


@pytest.fixture
def client2(user2):
    c = TestClient(fastapi_app)
    c.cookies.set("session", user2["cookie"])
    return c
