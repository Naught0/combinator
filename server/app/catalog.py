"""A user's Moxfield deck list, stored so it can be shown and sorted without Moxfield."""

from typing import Optional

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


def forget_missing(owner: str, listed: set[str], fmt: Optional[str] = None) -> None:
    """Drop entries for decks the user no longer has. With `fmt`, only entries of
    that format are considered (the listing only covered that format)."""
    sql = "SELECT deck_id FROM user_decks WHERE source = 'moxfield' AND owner = ?"
    args: tuple = (owner,)
    if fmt:
        sql += " AND json_extract(list_json, '$.format') = ?"
        args += (fmt,)
    rows = db.cache.fetch_all(sql, args, row=tuple[str])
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
        row=tuple[str],
    )
    decks = []
    for (raw,) in rows:
        try:
            decks.append(MoxfieldDeck.model_validate_json(raw))
        except ValueError:
            logger.warning("Skipping unreadable stored deck list entry")
    return decks


def mark_complete(owner: str, scope: str = "all") -> None:
    """Record that the stored list holds every one of the user's decks ("all") or
    every Commander deck ("commander"). A complete "all" list is never narrowed."""
    db.cache.execute(
        "INSERT INTO user_catalog (owner, scope) VALUES (?, ?) "
        "ON CONFLICT(owner) DO UPDATE SET listed_at = datetime('now'), "
        "scope = CASE WHEN user_catalog.scope = 'all' OR excluded.scope = 'all' "
        "THEN 'all' ELSE excluded.scope END",
        (owner, scope),
    )


def has_catalog(owner: str, fmt: Optional[str] = None) -> bool:
    """True when the stored list can answer a query for `fmt` (None or "any" means
    every format). Stays true during later scans; the change check keeps it current."""
    row = db.cache.fetch_one(
        "SELECT scope FROM user_catalog WHERE owner = ?", (owner,), row=tuple[str]
    )
    if row is None:
        return False
    return row[0] == "all" or (row[0] == "commander" and fmt == "commander")
