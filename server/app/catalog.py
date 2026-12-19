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


def has_catalog(owner: str) -> bool:
    """True once a full scan has finished and stored the user's decks."""
    row = db.cache.fetch_one(
        "SELECT (SELECT status FROM deck_index_jobs WHERE user_name = ?), "
        "(SELECT COUNT(*) FROM user_decks WHERE source = 'moxfield' AND owner = ?)",
        (owner, owner),
    )
    return bool(row and row[0] == "done" and row[1])
