import threading
import time
from typing import Optional

from app import catalog, db
from app.indexing import _is_cached, unlock
from app.logs import logger
from app.sources.moxfield import limiter
from app.sources.moxfield.api import (
    invalidate_user_list_cache,
    iter_user_decks_by_update,
)

REFRESH_COOLDOWN_S = 5 * 60

_claim_lock = threading.Lock()


def _claim(user_name: str) -> tuple[bool, int]:
    """Take the per-user cooldown slot. Returns (won, previous checked_at)."""
    now = int(time.time())
    with _claim_lock:
        db.cache.execute(
            "INSERT OR IGNORE INTO user_refresh (user_name, checked_at) VALUES (?, 0)",
            (user_name,),
        )
        row = db.cache.fetch_one(
            "SELECT checked_at FROM user_refresh WHERE user_name = ?",
            (user_name,),
            row=tuple[int],
        )
        prev = row[0] if row else 0
        if now - prev < REFRESH_COOLDOWN_S:
            return False, prev
        db.cache.execute(
            "UPDATE user_refresh SET checked_at = ? WHERE user_name = ?",
            (now, user_name),
        )
        return True, prev


def _release(user_name: str, prev: int) -> None:
    db.cache.execute(
        "UPDATE user_refresh SET checked_at = ? WHERE user_name = ?", (prev, user_name)
    )


def retry_after(checked_at: int) -> int:
    return max(0, checked_at + REFRESH_COOLDOWN_S - int(time.time()))


def _bust(deck_id: str, source_updated_at: str, owner: str) -> None:
    """Record the new timestamp and drop derived data so the deck is re-indexed."""
    db.cache.execute(
        "UPDATE deck_meta SET source_updated_at = ?, card_hash = NULL, "
        "combo_count = NULL, game_changer_count = NULL, owner = ?, "
        "index_error_at = NULL "
        "WHERE source = 'moxfield' AND deck_id = ?",
        (source_updated_at, owner, deck_id),
    )


def refresh_user(user_name: str) -> dict:
    with limiter.bulk_mode():
        return _refresh_user(user_name)


def _refresh_user(user_name: str) -> dict:
    """Cheaply find which of a user's decks changed on Moxfield and bust only those.

    Costs one search request (100 decks) in the common case: decks are read
    newest-update first and the scan stops at the first deck we already know is current.
    """
    won, prev = _claim(user_name)
    if not won:
        return {"checked": False, "changed": 0, "new": 0, "retry_after": retry_after(prev)}

    changed = new = 0
    try:
        for deck, ordered in iter_user_decks_by_update(user_name):
            theirs = deck.last_updated_at_utc
            catalog.upsert(user_name, deck)
            row = db.cache.fetch_one(
                "SELECT source_updated_at FROM deck_meta "
                "WHERE source = 'moxfield' AND deck_id = ?",
                (deck.public_id,),
                row=tuple[Optional[str]],
            )
            if row is None:
                db.cache.execute(
                    "INSERT OR IGNORE INTO deck_meta (source, deck_id, source_updated_at, owner) "
                    "VALUES ('moxfield', ?, ?, ?)",
                    (deck.public_id, theirs, user_name),
                )
                new += 1
                continue

            stored = row[0]
            if stored == theirs:
                current = True
            elif stored is None and _is_cached(deck.public_id, theirs):
                db.cache.execute(
                    "UPDATE deck_meta SET source_updated_at = ?, owner = ? "
                    "WHERE source = 'moxfield' AND deck_id = ?",
                    (theirs, user_name, deck.public_id),
                )
                current = True
            else:
                _bust(deck.public_id, theirs, user_name)
                changed += 1
                continue

            if current and ordered:
                break
    except Exception:
        _release(user_name, prev)
        raise

    if changed or new:
        invalidate_user_list_cache(user_name)
        unlock(user_name)
    logger.info(f"Refreshed {user_name}: changed={changed} new={new}")
    return {
        "checked": True,
        "changed": changed,
        "new": new,
        "retry_after": REFRESH_COOLDOWN_S,
    }
