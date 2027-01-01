import os
import secrets
import threading
import time
from datetime import datetime, timezone
from typing import NamedTuple, Optional

from app import catalog, db
from app.logs import logger
from app.models.moxfield import MoxfieldUserSearchParams
from app.sources.moxfield import limiter
from app.util import parse_utc
from app.snapshots import build_snapshot, link_deck_meta, load_deck
from app.sources.moxfield.api import NoDecksFoundError, get_moxfield_user_decks

INDEX_MAX_DECKS = 1000
STALE_HEARTBEAT_S = 5 * 60
INDEX_VALID_S = 24 * 60 * 60
FAILED_RETRY_S = 60

# The only standing limit is one running scan per logged-in user (enforced in the
# route). Fetching combos is slow enough to keep a scan at a pace a regular user
# could reach by hand. These are off by default, there in case we need them:
SECONDS_BETWEEN_DECKS = float(os.getenv("INDEX_SECONDS_BETWEEN_DECKS", "0"))
# cooldown before the same Moxfield user can be scanned again
LOCK_SECONDS = int(os.getenv("INDEX_LOCK_SECONDS", "0"))
# server-wide cap on running scans; 0 means no cap
MAX_RUNNING_JOBS = int(os.getenv("INDEX_MAX_RUNNING_JOBS", "0"))

_acquire_lock = threading.Lock()


class Job(NamedTuple):
    status: str
    total: int
    done: int
    failed: int
    started_at: int
    heartbeat: int
    locked_until: int
    requested_by: int
    scope: str


class RunningJob(NamedTuple):
    user_name: str
    total: int
    done: int
    failed: int


SCOPES = ("all", "commander")


def get_job(user_name: str) -> Optional[Job]:
    job = db.cache.fetch_one(
        f"SELECT {', '.join(Job._fields)} FROM deck_index_jobs WHERE user_name = ?",
        (user_name,),
        row=Job,
    )
    if job and job.status == "running" and time.time() - job.heartbeat > STALE_HEARTBEAT_S:
        return job._replace(status="failed")
    return job


def is_fully_indexed(user_name: str) -> bool:
    try:
        job = get_job(user_name)
    except Exception:
        logger.exception("Index lookup failed")
        return False
    return bool(
        job
        and job.status == "done"
        # counts are what combo sorting needs; a missing stored deck doesn't stop it
        and _missing_snapshots(user_name, job.scope) == 0
        and job.failed * 20 <= job.total
        and time.time() - job.heartbeat < INDEX_VALID_S
    )


def _in_scope(scope: Optional[str]) -> str:
    """SQL limiting deck_meta `m` to the decks a scan of `scope` would visit. A
    Commander-only scan never touches the user's other decks, so they can't count
    against it."""
    if scope != "commander":
        return ""
    return (
        " AND EXISTS (SELECT 1 FROM user_decks u WHERE u.source = m.source "
        "AND u.deck_id = m.deck_id AND json_extract(u.list_json, '$.format') = 'commander')"
    )


def _missing_snapshots(user_name: str, scope: Optional[str] = None) -> int:
    """Decks seen on Moxfield (new or changed) that still need a snapshot."""
    row = db.cache.fetch_one(
        "SELECT COUNT(*) FROM deck_meta m WHERE m.source = 'moxfield' AND m.owner = ? "
        "AND m.card_hash IS NULL AND m.index_error_at IS NULL" + _in_scope(scope),
        (user_name,),
        row=tuple[int],
    )
    return row[0] if row else 0


def _missing_stored_decks(user_name: str, scope: Optional[str] = None) -> int:
    """Decks with combos but no stored copy, so their page would wait on Moxfield."""
    row = db.cache.fetch_one(
        "SELECT COUNT(*) FROM deck_meta m WHERE m.source = 'moxfield' AND m.owner = ? "
        "AND m.card_hash IS NOT NULL AND m.index_error_at IS NULL AND NOT EXISTS "
        "(SELECT 1 FROM deck_cache c WHERE c.source = m.source AND c.deck_id = m.deck_id)"
        + _in_scope(scope),
        (user_name,),
        row=tuple[int],
    )
    return row[0] if row else 0


def pending_count(user_name: str, scope: Optional[str] = None) -> int:
    """Decks a scan of `scope` would still fetch: no snapshot yet, or no stored copy."""
    return _missing_snapshots(user_name, scope) + _missing_stored_decks(user_name, scope)


def running_job_for(user_id: int) -> Optional[RunningJob]:
    """The scan this user started that is still alive, if any."""
    return db.cache.fetch_one(
        "SELECT user_name, total, done, failed FROM deck_index_jobs "
        "WHERE status = 'running' AND requested_by = ? AND heartbeat > ? "
        "ORDER BY started_at DESC LIMIT 1",
        (user_id, int(time.time()) - STALE_HEARTBEAT_S),
        row=RunningJob,
    )


def unlock(user_name: str) -> None:
    """Let a finished index be re-run right away because decks changed."""
    db.cache.execute(
        "UPDATE deck_index_jobs SET locked_until = 0 "
        "WHERE user_name = ? AND (status != 'running' OR heartbeat < ?)",
        (user_name, int(time.time()) - STALE_HEARTBEAT_S),
    )


def running_jobs() -> list[tuple[str, int]]:
    return db.cache.fetch_all(
        "SELECT user_name, requested_by FROM deck_index_jobs "
        "WHERE status = 'running' AND heartbeat > ?",
        (int(time.time()) - STALE_HEARTBEAT_S,),
        row=tuple[str, int],
    )


def try_start(user_name: str, user_id: int, scope: str = "all") -> Optional[str]:
    """Take the per-user lock; the token is returned only to the winner."""
    if scope not in SCOPES:
        raise ValueError(f"unknown scan scope {scope!r}")
    now = int(time.time())
    token = secrets.token_urlsafe(16)
    with _acquire_lock:
        db.cache.execute(
            "INSERT OR IGNORE INTO deck_index_jobs (user_name, token, requested_by, "
            "status, started_at, heartbeat, locked_until, scope) "
            "VALUES (?, ?, ?, 'running', ?, ?, ?, ?)",
            (user_name, token, user_id, now, now, now + LOCK_SECONDS, scope),
        )
        db.cache.execute(
            "UPDATE deck_index_jobs SET token = ?, requested_by = ?, status = 'running', "
            "total = 0, done = 0, failed = 0, started_at = ?, heartbeat = ?, "
            "locked_until = ?, scope = ? WHERE user_name = ? AND "
            "((status != 'running' AND locked_until <= ?) OR heartbeat < ?)",
            (
                token,
                user_id,
                now,
                now,
                now + LOCK_SECONDS,
                scope,
                user_name,
                now,
                now - STALE_HEARTBEAT_S,
            ),
        )
        row = db.cache.fetch_one(
            "SELECT token FROM deck_index_jobs WHERE user_name = ?",
            (user_name,),
            row=tuple[str],
        )
    return token if row and row[0] == token else None


def resume_interrupted() -> list[str]:
    """Continue scans a restart cut off (deploy, crash, dev reload).

    Runs at startup. The server is one process, so any job still marked running
    lost its thread. Each gets a new token, which also stops a stray old thread
    from writing, and finished decks are skipped as cached.
    """
    rows = db.cache.fetch_all(
        "SELECT user_name FROM deck_index_jobs WHERE status = 'running'", row=tuple[str]
    )
    resumed = []
    for (user_name,) in rows:
        token = secrets.token_urlsafe(16)
        db.cache.execute(
            "UPDATE deck_index_jobs SET token = ?, heartbeat = ? "
            "WHERE user_name = ? AND status = 'running'",
            (token, int(time.time()), user_name),
        )
        logger.info(f"Resuming interrupted scan of {user_name}")
        start_in_background(user_name, token)
        resumed.append(user_name)
    return resumed


def start_in_background(user_name: str, token: str) -> None:
    threading.Thread(
        target=_run, args=(user_name, token), name=f"index-{user_name}", daemon=True
    ).start()


def _update(user_name: str, token: str, **fields) -> None:
    fields["heartbeat"] = int(time.time())
    sets = ", ".join(f"{k} = ?" for k in fields)
    db.cache.execute(
        f"UPDATE deck_index_jobs SET {sets} WHERE user_name = ? AND token = ?",
        (*fields.values(), user_name, token),
    )


def _is_cached(deck_id: str, last_updated: str) -> bool:
    """Current only with both its combos and a stored copy for instant page loads."""
    row = db.cache.fetch_one(
        "SELECT m.updated_at FROM deck_meta m WHERE m.source = 'moxfield' "
        "AND m.deck_id = ? AND m.card_hash IS NOT NULL AND EXISTS "
        "(SELECT 1 FROM deck_cache c WHERE c.source = m.source AND c.deck_id = m.deck_id)",
        (deck_id,),
        row=tuple[str],
    )
    if not row:
        return False
    try:
        return parse_utc(row[0]) >= parse_utc(last_updated)
    except ValueError:
        return False


def _list_decks(user_name: str, fmt: Optional[str] = None) -> tuple[list, bool]:
    """A user's decks (up to INDEX_MAX_DECKS, only `fmt` if given) and whether the
    listing is complete."""
    decks = []
    page = 1
    complete = False
    while len(decks) < INDEX_MAX_DECKS:
        params = MoxfieldUserSearchParams(
            authorUserNames=[user_name], pageNumber=page, pageSize=100, fmt=fmt
        )
        try:
            data = get_moxfield_user_decks(params)
        except NoDecksFoundError:
            complete = True
            break
        decks.extend(data.data)
        if page >= data.total_pages:
            complete = True
            break
        page += 1
    return decks[:INDEX_MAX_DECKS], complete and len(decks) <= INDEX_MAX_DECKS


def forget_removed_decks(user_name: str, listed: set[str]) -> None:
    """Drop rows for decks the user no longer has, so they cannot stay pending forever."""
    rows = db.cache.fetch_all(
        "SELECT deck_id FROM deck_meta WHERE source = 'moxfield' AND owner = ?",
        (user_name,),
        row=tuple[str],
    )
    for (deck_id,) in rows:
        if deck_id not in listed:
            db.cache.execute(
                "DELETE FROM deck_meta WHERE source = 'moxfield' AND deck_id = ?",
                (deck_id,),
            )


def _mark_failed(user_name: str, deck_id: str) -> None:
    db.cache.execute(
        "INSERT OR IGNORE INTO deck_meta (source, deck_id, owner) "
        "VALUES ('moxfield', ?, ?)",
        (deck_id, user_name),
    )
    db.cache.execute(
        "UPDATE deck_meta SET index_error_at = datetime('now') "
        "WHERE source = 'moxfield' AND deck_id = ?",
        (deck_id,),
    )


def _run(user_name: str, token: str) -> None:
    with limiter.bulk_mode():
        _run_crawl(user_name, token)


def _run_crawl(user_name: str, token: str) -> None:
    try:
        job = get_job(user_name)
        scope = job.scope if job else "all"
        fmt = "commander" if scope == "commander" else None
        decks, complete = _list_decks(user_name, fmt)
        for d in decks:
            catalog.upsert(user_name, d)
        if complete:
            listed = {d.public_id for d in decks}
            if fmt is None:
                forget_removed_decks(user_name, listed)
            # a Commander-only listing says nothing about the user's other decks
            catalog.forget_missing(user_name, listed, fmt)
            catalog.mark_complete(user_name, scope)
        _update(user_name, token, total=len(decks))
        done = failed = 0
        for deck in decks:
            if not _is_cached(deck.public_id, deck.last_updated_at_utc):
                fetched_at = datetime.now(timezone.utc)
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
                        fetched_at=fetched_at,
                    )
                except Exception:
                    logger.exception(f"Index failed for deck {deck.public_id}")
                    failed += 1
                    _mark_failed(user_name, deck.public_id)
                if SECONDS_BETWEEN_DECKS:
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
