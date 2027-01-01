from typing import NamedTuple, Optional

from app import db
from app.logs import logger
from app.models.api import Deck

MAX_ROWS = 30_000
EVICT_TO = int(MAX_ROWS * 0.9)


def store(deck: Deck) -> None:
    """Keep the server-fetched deck so any later visitor gets an instant first paint."""
    if not db.cache.available or not deck.hash:
        return
    try:
        db.cache.execute(
            "INSERT OR REPLACE INTO deck_cache (source, deck_id, hash, meta_json, "
            "cards_json, last_used_at) VALUES (?, ?, ?, ?, ?, datetime('now'))",
            (
                deck.source,
                deck.id,
                deck.hash,
                db.pack_json(deck.meta.model_dump(mode="json")),
                db.pack_json([_card(c) for c in deck.cards]),
            ),
        )
        evict()
    except Exception:
        logger.exception("Could not cache deck")


def forget(source: str, deck_id: str) -> None:
    try:
        db.cache.execute(
            "DELETE FROM deck_cache WHERE source = ? AND deck_id = ?", (source, deck_id)
        )
    except Exception:
        logger.exception("Could not drop cached deck")


def evict() -> None:
    """Least recently used rows go first once the table passes MAX_ROWS."""
    row = db.cache.fetch_one("SELECT COUNT(*) FROM deck_cache", row=tuple[int])
    if not row or row[0] <= MAX_ROWS:
        return
    db.cache.execute(
        "DELETE FROM deck_cache WHERE rowid IN "
        "(SELECT rowid FROM deck_cache ORDER BY last_used_at ASC LIMIT ?)",
        (row[0] - EVICT_TO,),
    )


class CachedDeck(NamedTuple):
    hash: str
    meta_json: str
    cards_json: str
    fetched_at: str


def load(source: str, deck_id: str) -> Optional[dict]:
    row = db.cache.fetch_one(
        "SELECT hash, meta_json, cards_json, fetched_at FROM deck_cache "
        "WHERE source = ? AND deck_id = ?",
        (source, deck_id),
        row=CachedDeck,
    )
    if not row:
        return None
    try:
        db.cache.execute(
            "UPDATE deck_cache SET last_used_at = datetime('now') "
            "WHERE source = ? AND deck_id = ? AND last_used_at < datetime('now', '-1 hour')",
            (source, deck_id),
        )
    except Exception:
        logger.exception("Could not touch cached deck")
    return {
        "id": deck_id,
        "source": source,
        "hash": row.hash,
        "meta": db.unpack_json(row.meta_json),
        "cards": db.unpack_json(row.cards_json),
        "fetched_at": row.fetched_at,
    }


def load_format(source: str, deck_id: str) -> Optional[str]:
    row = db.cache.fetch_one(
        "SELECT meta_json FROM deck_cache WHERE source = ? AND deck_id = ?",
        (source, deck_id),
        row=tuple[str],
    )
    return db.unpack_json(row[0]).get("format") if row else None


def _card(c) -> dict:
    return c if isinstance(c, dict) else c.model_dump(mode="json")
