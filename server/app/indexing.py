import secrets
import threading
import time
from datetime import datetime, timezone
from typing import Optional

from app import db
from app.logs import logger
from app.models.moxfield import MoxfieldUserSearchParams
from app.sources.moxfield import limiter
from app.snapshots import build_snapshot, link_deck_meta, load_deck
from app.sources.moxfield.api import NoDecksFoundError, get_moxfield_user_decks

INDEX_MAX_DECKS = 1000
SECONDS_BETWEEN_DECKS = 2.0
LOCK_SECONDS = 60 * 60
STALE_HEARTBEAT_S = 5 * 60
INDEX_VALID_S = 24 * 60 * 60
MAX_RUNNING_JOBS = 2
FAILED_RETRY_S = 60

_acquire_lock = threading.Lock()


def get_job(user_name: str) -> Optional[dict]:
    row = db.fetch_one(
        "SELECT status, total, done, failed, started_at, heartbeat, locked_until, "
        "requested_by FROM deck_index_jobs WHERE user_name = ?",
        (user_name,),
    )
    if row is None:
        return None
    keys = (
        "status",
        "total",
        "done",
        "failed",
        "started_at",
        "heartbeat",
        "locked_until",
        "requested_by",
    )
    job = dict(zip(keys, row))
    if job["status"] == "running" and time.time() - job["heartbeat"] > STALE_HEARTBEAT_S:
        job["status"] = "failed"
    return job


def is_fully_indexed(user_name: str) -> bool:
    try:
        job = get_job(user_name)
    except Exception:
        logger.exception("Index lookup failed")
        return False
    return bool(
        job
        and job["status"] == "done"
        and pending_count(user_name) == 0
        and job["failed"] * 20 <= job["total"]
        and time.time() - job["heartbeat"] < INDEX_VALID_S
    )


def pending_count(user_name: str) -> int:
    """Decks seen on Moxfield (new or changed) that still need a snapshot."""
    row = db.fetch_one(
        "SELECT COUNT(*) FROM deck_meta WHERE source = 'moxfield' AND owner = ? "
        "AND card_hash IS NULL",
        (user_name,),
    )
    return row[0] if row else 0


def unlock(user_name: str) -> None:
    """Let a finished index be re-run right away because decks changed."""
    db.execute(
        "UPDATE deck_index_jobs SET locked_until = 0 "
        "WHERE user_name = ? AND status != 'running'",
        (user_name,),
    )


def running_jobs() -> list[tuple[str, int]]:
    rows = db.fetch_all(
        "SELECT user_name, requested_by FROM deck_index_jobs "
        "WHERE status = 'running' AND heartbeat > ?",
        (int(time.time()) - STALE_HEARTBEAT_S,),
    )
    return [(r[0], r[1]) for r in rows]


def try_start(user_name: str, user_id: int) -> Optional[str]:
    """Take the per-user lock; the token is returned only to the winner."""
    now = int(time.time())
    token = secrets.token_urlsafe(16)
    with _acquire_lock:
        db.execute(
            "INSERT OR IGNORE INTO deck_index_jobs (user_name, token, requested_by, "
            "status, started_at, heartbeat, locked_until) VALUES (?, ?, ?, 'running', ?, ?, ?)",
            (user_name, token, user_id, now, now, now + LOCK_SECONDS),
        )
        db.execute(
            "UPDATE deck_index_jobs SET token = ?, requested_by = ?, status = 'running', "
            "total = 0, done = 0, failed = 0, started_at = ?, heartbeat = ?, "
            "locked_until = ? WHERE user_name = ? AND locked_until <= ? "
            "AND (status != 'running' OR heartbeat < ?)",
            (
                token,
                user_id,
                now,
                now,
                now + LOCK_SECONDS,
                user_name,
                now,
                now - STALE_HEARTBEAT_S,
            ),
        )
        row = db.fetch_one(
            "SELECT token FROM deck_index_jobs WHERE user_name = ?", (user_name,)
        )
    return token if row and row[0] == token else None


def start_in_background(user_name: str, token: str) -> None:
    threading.Thread(
        target=_run, args=(user_name, token), name=f"index-{user_name}", daemon=True
    ).start()


def _update(user_name: str, token: str, **fields) -> None:
    fields["heartbeat"] = int(time.time())
    sets = ", ".join(f"{k} = ?" for k in fields)
    db.execute(
        f"UPDATE deck_index_jobs SET {sets} WHERE user_name = ? AND token = ?",
        (*fields.values(), user_name, token),
    )


def _is_cached(deck_id: str, last_updated: str) -> bool:
    row = db.fetch_one(
        "SELECT updated_at FROM deck_meta WHERE source = 'moxfield' AND deck_id = ? "
        "AND card_hash IS NOT NULL",
        (deck_id,),
    )
    if not row:
        return False
    try:
        cached_at = datetime.fromisoformat(row[0]).replace(tzinfo=timezone.utc)
        updated = datetime.fromisoformat(last_updated.replace("Z", "+00:00"))
        if updated.tzinfo is None:
            updated = updated.replace(tzinfo=timezone.utc)
    except ValueError:
        return False
    return cached_at >= updated


def _list_decks(user_name: str) -> list:
    decks = []
    page = 1
    while len(decks) < INDEX_MAX_DECKS:
        params = MoxfieldUserSearchParams(
            authorUserNames=[user_name], pageNumber=page, pageSize=100
        )
        try:
            data = get_moxfield_user_decks(params)
        except NoDecksFoundError:
            break
        decks.extend(data.data)
        if page >= data.total_pages:
            break
        page += 1
        time.sleep(SECONDS_BETWEEN_DECKS)
    return decks[:INDEX_MAX_DECKS]


def _run(user_name: str, token: str) -> None:
    with limiter.bulk_mode():
        _run_crawl(user_name, token)


def _run_crawl(user_name: str, token: str) -> None:
    try:
        decks = _list_decks(user_name)
        _update(user_name, token, total=len(decks))
        done = failed = 0
        for deck in decks:
            if not _is_cached(deck.public_id, deck.last_updated_at_utc):
                try:
                    full = load_deck("moxfield", deck.public_id)
                    counts = build_snapshot(full)
                    link_deck_meta(
                        "moxfield",
                        deck.public_id,
                        full.hash,
                        counts,
                        full,
                        source_updated_at=deck.last_updated_at_utc,
                        owner=user_name,
                    )
                except Exception:
                    logger.exception(f"Index failed for deck {deck.public_id}")
                    failed += 1
                time.sleep(SECONDS_BETWEEN_DECKS)
            done += 1
            _update(user_name, token, done=done, failed=failed)
        _update(user_name, token, status="done")
    except Exception:
        logger.exception(f"Indexing {user_name} failed")
        try:
            _update(
                user_name,
                token,
                status="failed",
                locked_until=int(time.time()) + FAILED_RETRY_S,
            )
        except Exception:
            pass
