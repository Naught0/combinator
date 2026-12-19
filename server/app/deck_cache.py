from typing import Optional

from app import db
from app.logs import logger
from app.models.api import Deck

def store(deck: Deck) -> None:
    """Keep the server-fetched deck so any later visitor gets an instant first paint.
    Never evicted: stored decks are evergreen, replaced only by a newer fetch."""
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
    except Exception:
        logger.exception("Could not cache deck")


def forget(source: str, deck_id: str) -> None:
    try:
        db.cache.execute(
            "DELETE FROM deck_cache WHERE source = ? AND deck_id = ?", (source, deck_id)
        )
    except Exception:
        logger.exception("Could not drop cached deck")


def load(source: str, deck_id: str) -> Optional[dict]:
    row = db.cache.fetch_one(
        "SELECT hash, meta_json, cards_json, fetched_at FROM deck_cache "
        "WHERE source = ? AND deck_id = ?",
        (source, deck_id),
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
        "hash": row[0],
        "meta": db.unpack_json(row[1]),
        "cards": db.unpack_json(row[2]),
        "fetched_at": row[3],
    }


def _card(c) -> dict:
    return c if isinstance(c, dict) else c.model_dump(mode="json")
