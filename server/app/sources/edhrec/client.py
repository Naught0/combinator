"""The only code that sends requests to EDHREC. Its limits are explained in docs/edhrec.md."""

import threading
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional

import requests

from app import const, db
from app.logs import logger

PAGES_URL = "https://json.edhrec.com/pages/{}.json"
FEED_URL = "https://edhrec.com/articles/feed"

SECONDS_BETWEEN_REQUESTS = 3.0
MAX_REQUESTS_PER_DAY = 300
PAUSE_AFTER_REFUSAL_S = 60 * 60
MAX_WAIT_S = 12.0
TIMEOUT_S = 10


class EdhrecUnavailable(Exception):
    """EDHREC refused, failed, or we're holding back; use what's stored."""


@dataclass
class Reply:
    """`content` is None when the page is unchanged or doesn't exist."""

    content: Optional[bytes] = None
    missing: bool = False
    etag: Optional[str] = None
    modified: Optional[str] = None


# Held for a whole request, pause included: one at a time, never in parallel.
# A single server process is assumed, as for the Moxfield limiter.
_turn = threading.Lock()
_last_request = 0.0


def get_state(key: str) -> int:
    row = db.cache.fetch_one(
        "SELECT value FROM edhrec_state WHERE key = ?", (key,), row=tuple[int]
    )
    return row[0] if row else 0


def set_state(key: str, value: int) -> None:
    db.cache.execute(
        "INSERT OR REPLACE INTO edhrec_state (key, value) VALUES (?, ?)", (key, value)
    )


def _count_request() -> None:
    """Counted in the database, so restarts can't reset the day's total."""
    today = f"requests:{datetime.now(timezone.utc):%Y-%m-%d}"
    count = get_state(today)
    if count >= MAX_REQUESTS_PER_DAY:
        raise EdhrecUnavailable("Daily request limit reached")
    if count == 0:
        db.cache.execute("DELETE FROM edhrec_state WHERE key LIKE 'requests:%'")
    set_state(today, count + 1)


def _pause(reason: str) -> EdhrecUnavailable:
    logger.warning(f"Pausing EDHREC requests: {reason}")
    set_state("paused_until", int(time.time()) + PAUSE_AFTER_REFUSAL_S)
    return EdhrecUnavailable(reason)


def get(url: str, etag: Optional[str] = None, modified: Optional[str] = None) -> Reply:
    global _last_request
    if not const.EDHREC_ENABLED:
        raise EdhrecUnavailable("EDHREC is turned off")
    if not _turn.acquire(timeout=MAX_WAIT_S):
        raise EdhrecUnavailable("Too many EDHREC requests waiting")
    try:
        if get_state("paused_until") > time.time():
            raise EdhrecUnavailable("EDHREC requests are paused")
        _count_request()
        wait = _last_request + SECONDS_BETWEEN_REQUESTS - time.monotonic()
        if _last_request and wait > 0:
            time.sleep(wait)
        try:
            return _send(url, etag, modified)
        finally:
            _last_request = time.monotonic()
    finally:
        _turn.release()


def _send(url: str, etag: Optional[str], modified: Optional[str]) -> Reply:
    headers = {"User-Agent": const.EDHREC_USER_AGENT}
    if etag:
        headers["If-None-Match"] = etag
    if modified:
        headers["If-Modified-Since"] = modified
    logger.info(f"EDHREC request: {url}")
    try:
        resp = requests.get(url, headers=headers, timeout=TIMEOUT_S)
    except requests.RequestException as e:
        raise _pause(type(e).__name__) from e
    if resp.status_code == 304:
        return Reply(etag=etag, modified=modified)
    # Their file storage answers "AccessDenied" for a page that doesn't exist; any
    # other 403 is a refusal
    if resp.status_code == 404 or (
        resp.status_code == 403 and b"<Code>AccessDenied</Code>" in resp.content[:500]
    ):
        return Reply(missing=True)
    if resp.status_code != 200:
        raise _pause(f"status {resp.status_code}")
    return Reply(
        content=resp.content,
        etag=resp.headers.get("ETag"),
        modified=resp.headers.get("Last-Modified"),
    )
