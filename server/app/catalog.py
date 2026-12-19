"""A user's Moxfield deck list, stored so it can be shown and sorted without Moxfield."""

from app import db
from app.logs import logger
from app.models.moxfield import MoxfieldDeck


def upsert(owner: str, deck: MoxfieldDeck) -> None:
    if not db.cache.available:
        return
    try:
        db.cache.execute(
            "INSERT INTO user_decks (source, deck_id, owner, list_json) "
            "VALUES ('moxfield', ?, ?, ?) "
            "ON CONFLICT(source, deck_id) DO UPDATE SET owner = excluded.owner, "
            "list_json = excluded.list_json, listed_at = datetime('now')",
            (deck.public_id, owner, deck.model_dump_json(by_alias=True)),
        )
    except Exception:
        logger.exception("Could not store deck list entry")


def forget_missing(owner: str, listed: set[str]) -> None:
    """Drop entries for decks the user no longer has."""
    rows = db.cache.fetch_all(
        "SELECT deck_id FROM user_decks WHERE source = 'moxfield' AND owner = ?",
        (owner,),
    )
    for (deck_id,) in rows:
        if deck_id not in listed:
            db.cache.execute(
                "DELETE FROM user_decks WHERE source = 'moxfield' AND deck_id = ?",
                (deck_id,),
            )


def load(owner: str) -> list[MoxfieldDeck]:
    rows = db.cache.fetch_all(
        "SELECT list_json FROM user_decks WHERE source = 'moxfield' AND owner = ?",
        (owner,),
    )
    decks = []
    for (raw,) in rows:
        try:
            decks.append(MoxfieldDeck.model_validate_json(raw))
        except ValueError:
            logger.warning("Skipping unreadable stored deck list entry")
    return decks


def mark_complete(owner: str) -> None:
    """Record that the stored list holds every one of the user's decks."""
    db.cache.execute(
        "INSERT INTO user_catalog (owner) VALUES (?) "
        "ON CONFLICT(owner) DO UPDATE SET listed_at = datetime('now')",
        (owner,),
    )


def has_catalog(owner: str) -> bool:
    """True once a scan has stored the user's complete deck list (stays true
    during later scans; the change check keeps it current between scans)."""
    row = db.cache.fetch_one("SELECT 1 FROM user_catalog WHERE owner = ?", (owner,))
    return row is not None
