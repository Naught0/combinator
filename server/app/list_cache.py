"""Stored Moxfield deck list responses: shown first, replaced by a live fetch."""

from typing import Optional

from app import db
from app.logs import logger
from app.models.moxfield import MoxfieldUserSearchParams


def key_for(params: MoxfieldUserSearchParams) -> str:
    return params.model_dump_json(by_alias=True)


def load(params: MoxfieldUserSearchParams) -> Optional[dict]:
    if not db.cache.available:
        return None
    try:
        row = db.cache.fetch_one(
            "SELECT response_json, fetched_at FROM user_list_cache WHERE cache_key = ?",
            (key_for(params),),
            row=tuple[str, str],
        )
    except Exception:
        logger.exception("Could not read stored deck list")
        return None
    if not row:
        return None
    return {**db.unpack_json(row[0]), "cachedAt": row[1]}


def store(params: MoxfieldUserSearchParams, owner: str, response: dict) -> None:
    if not db.cache.available:
        return
    try:
        db.cache.execute(
            "INSERT INTO user_list_cache (cache_key, owner, response_json) VALUES (?, ?, ?) "
            "ON CONFLICT(cache_key) DO UPDATE SET response_json = excluded.response_json, "
            "owner = excluded.owner, fetched_at = datetime('now')",
            (key_for(params), owner, db.pack_json(response)),
        )
    except Exception:
        logger.exception("Could not store deck list")


def knows_user(owner: str) -> bool:
    """We've listed this user's decks before, so they exist."""
    if not db.cache.available:
        return False
    try:
        row = db.cache.fetch_one(
            "SELECT 1 FROM user_list_cache WHERE owner = ? "
            "UNION SELECT 1 FROM user_decks WHERE owner = ? LIMIT 1",
            (owner, owner),
            row=tuple[int],
        )
    except Exception:
        return False
    return row is not None
