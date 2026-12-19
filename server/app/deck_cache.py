from typing import Optional

from app import db
from app.logs import logger
from app.models.api import Deck


def store(deck: Deck) -> None:
    """Keep the server-fetched deck so any later visitor gets an instant first paint."""
    if not db.is_configured() or not deck.hash:
        return
    try:
        db.execute(
            "INSERT OR REPLACE INTO deck_cache (source, deck_id, hash, meta_json, cards_json) "
            "VALUES (?, ?, ?, ?, ?)",
            (
                deck.source,
                deck.id,
                deck.hash,
                db.pack_json(deck.meta.model_dump(mode="json")),
                db.pack_json([_card(c) for c in deck.cards]),
            ),
        )
        db.execute(
            "DELETE FROM deck_cache WHERE fetched_at <= datetime('now', ?)",
            (db.SNAPSHOT_TTL,),
        )
    except Exception:
        logger.exception("Could not cache deck")


def load(source: str, deck_id: str) -> Optional[dict]:
    row = db.fetch_one(
        "SELECT hash, meta_json, cards_json, fetched_at FROM deck_cache "
        "WHERE source = ? AND deck_id = ? AND fetched_at > datetime('now', ?)",
        (source, deck_id, db.SNAPSHOT_TTL),
    )
    if not row:
        return None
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
