"""Decks a logged-in user saved: links to a deck site, or lists they pasted."""

import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from app import db, deck_cache
from app.card_list import card_key, parse_card_list, unmatched_names
from app.deck_hash import card_hash
from app.logs import logger
from app.models.api import DeckMeta, DeckResponse, ScryfallCard, Source
from app.snapshots import build_snapshot, load_deck
from app.sources.scryfall.api import get_scryfall_cards
from app.util import front_name, iso_utc, parse_utc

MAX_PER_USER = 500
PASTE = "paste"
# Saving a deck right after viewing it reuses the copy that view stored
REUSE_CACHED_FOR = timedelta(minutes=10)

NOW = "strftime('%Y-%m-%d %H:%M:%f', 'now')"
SUMMARY_COLUMNS = (
    "id, source, deck_id, name, author, url, format, bracket, art, card_count, "
    "hash, created_at, updated_at"
)


@dataclass
class Content:
    """What a save, edit or resync writes; the rest of the row is identity."""

    name: str
    author: Optional[str]
    url: Optional[str]
    format: Optional[str]
    bracket: Optional[int]
    cards: list[ScryfallCard]
    hash: str
    card_count: int
    list_text: Optional[str] = None


def cover_art(cards: list[ScryfallCard], format: Optional[str]) -> Optional[str]:
    """Scryfall art for a deck's tile: its commander if it has one, else the first spell."""
    pictured = [c for c in cards if "/normal/" in c.image]
    legends = [c for c in pictured if "Legendary Creature" in c.type]
    spells = [c for c in pictured if "Land" not in front_name(c.type)]
    singleton = format in {"commander", "pauper_commander", "predh"} or (
        format is None and len(cards) >= 60
    )
    pick = next(iter((legends if singleton else []) or spells or pictured), None)
    return pick.image.replace("/normal/", "/art_crop/") if pick else None


def linked_content(source: Source, deck_id: str, fresh: bool = False) -> Content:
    deck = None if fresh else _recently_cached(source, deck_id)
    if deck is None:
        deck = load_deck(source, deck_id)
    return Content(
        name=deck.meta.name.strip() or "Untitled deck",
        author=deck.meta.author,
        url=deck.meta.url,
        format=deck.meta.format,
        bracket=deck.meta.bracket,
        cards=deck.cards,
        hash=deck.hash or card_hash(c.name for c in deck.cards),
        # deck sites hand us names only, so this counts distinct cards
        card_count=len(deck.cards),
    )


def _recently_cached(source: Source, deck_id: str) -> Optional[DeckResponse]:
    if not db.cache.available:
        return None
    try:
        cached = deck_cache.load(source, deck_id)
        if cached is None:
            return None
        age = datetime.now(timezone.utc) - parse_utc(cached["fetched_at"])
        return DeckResponse(**cached) if age < REUSE_CACHED_FOR else None
    except Exception:
        logger.exception("Could not reuse the cached deck")
        return None


def pasted_content(
    name: str,
    author: str,
    format: Optional[str],
    text: str,
    quantities: dict[str, int],
    known: Optional[list[ScryfallCard]] = None,
    lookup: Optional[list[str]] = None,
) -> tuple[Content, list[str]]:
    """Look the list's cards up; also returns the names that matched nothing.

    An edit passes the cards the deck already had as `known` and only the names
    it adds as `lookup`, so small changes don't fetch the whole list again."""
    names = list(quantities) if lookup is None else lookup
    found = [ScryfallCard(**c) for c in get_scryfall_cards(names)] if names else []
    by_key = {card_key(c.name): c for c in [*(known or []), *found]}
    # a two-part card can be listed by its second half as well
    for c in found:
        by_key.setdefault(c.name.split("//")[-1].strip().lower(), c)
    in_order = (by_key.get(card_key(n)) for n in quantities)
    cards = list({c.name: c for c in in_order if c}.values())
    content = Content(
        name=name,
        author=author,
        url=None,
        format=format,
        bracket=None,
        cards=cards,
        hash=card_hash(c.name for c in cards),
        card_count=sum(quantities.values()),
        list_text=text,
    )
    return content, unmatched_names(list(quantities), [c.name for c in cards])


def _content_values(c: Content) -> tuple:
    return (
        c.name,
        c.author,
        c.url,
        c.format,
        c.bracket,
        cover_art(c.cards, c.format),
        c.card_count,
        c.hash,
        "\n".join(card.name for card in c.cards),
        c.list_text,
        # a linked deck's cards are always read from its source instead
        db.pack_json([card.model_dump(mode="json") for card in c.cards])
        if c.list_text is not None
        else None,
    )


CONTENT_COLUMNS = (
    "name",
    "author",
    "url",
    "format",
    "bracket",
    "art",
    "card_count",
    "hash",
    "card_names",
    "list_text",
    "cards_json",
)


def is_full(user_id: int) -> bool:
    row = db.fetch_one("SELECT COUNT(*) FROM saved_decks WHERE user_id = ?", (user_id,))
    return bool(row) and row[0] >= MAX_PER_USER


def find_linked(user_id: int, source: str, deck_id: str) -> Optional[str]:
    row = db.fetch_one(
        "SELECT id FROM saved_decks WHERE user_id = ? AND source = ? AND deck_id = ?",
        (user_id, source, deck_id),
    )
    return row[0] if row else None


def insert(user_id: int, source: str, deck_id: Optional[str], content: Content) -> str:
    """Save a deck; saving the same link again updates the one already there."""
    id = secrets.token_urlsafe(12)
    updates = ", ".join(f"{c} = excluded.{c}" for c in CONTENT_COLUMNS)
    db.execute(
        f"INSERT INTO saved_decks (id, user_id, source, deck_id, {', '.join(CONTENT_COLUMNS)}, "
        f"created_at, updated_at) VALUES (?, ?, ?, ?, "
        f"{', '.join('?' for _ in CONTENT_COLUMNS)}, {NOW}, {NOW}) "
        f"ON CONFLICT(user_id, source, deck_id) DO UPDATE SET {updates}, "
        "updated_at = excluded.updated_at",
        (id, user_id, source, deck_id or id, *_content_values(content)),
    )
    return find_linked(user_id, source, deck_id or id) or id


def update(user_id: int, id: str, content: Content) -> None:
    db.execute(
        f"UPDATE saved_decks SET {', '.join(f'{c} = ?' for c in CONTENT_COLUMNS)}, "
        f"updated_at = {NOW} WHERE user_id = ? AND id = ?",
        (*_content_values(content), user_id, id),
    )


def delete(user_id: int, id: str) -> None:
    db.execute("DELETE FROM saved_decks WHERE user_id = ? AND id = ?", (user_id, id))
    db.execute(
        "DELETE FROM user_favorites WHERE user_id = ? AND kind = 'deck' AND value = ?",
        (user_id, f"paste/{id}"),
    )


def get(user_id: int, id: str) -> Optional[dict]:
    """One saved deck, with its text and cards when it is a pasted list."""
    row = db.fetch_one(
        f"SELECT {SUMMARY_COLUMNS}, list_text, cards_json FROM saved_decks "
        "WHERE user_id = ? AND id = ?",
        (user_id, id),
    )
    if not row:
        return None
    cards = db.unpack_json(row[14]) if row[14] else None
    return {
        **_summary(row),
        "hash": row[10],
        "list": row[13],
        "cards": cards,
        "quantities": _quantities(row[13], cards) if row[13] is not None else None,
    }


def _quantities(text: str, cards: list[dict]) -> dict[str, int]:
    """How many of each card a pasted list has, by the card's full name."""
    listed: dict[str, int] = {}
    for name, quantity in parse_card_list(text).items():
        listed[card_key(name)] = listed.get(card_key(name), 0) + quantity
    return {c["name"]: listed.get(card_key(c["name"]), 1) for c in cards}


def _summary(row: tuple) -> dict:
    return {
        "id": row[0],
        "source": row[1],
        "deck_id": row[2],
        "name": row[3],
        "author": row[4],
        "url": row[5],
        "format": row[6],
        "bracket": row[7],
        "art": row[8],
        "card_count": row[9],
        "created_at": iso_utc(row[11]),
        "updated_at": iso_utc(row[12]),
    }


SORT_FIELDS = {
    "created": "created_at",
    "updated": "updated_at",
    "name": "name",
    "bracket": "bracket",
    "combos": "combo_count",
}


def search(
    user_id: int,
    filter: str = "",
    fmt: Optional[str] = None,
    bracket: Optional[int] = None,
    sort: str = "updated",
    ascending: bool = False,
    page: int = 1,
    size: int = 12,
) -> dict:
    """A page of the user's decks, in the envelope Moxfield's deck search uses."""
    sql = f"SELECT {SUMMARY_COLUMNS} FROM saved_decks WHERE user_id = ?"
    params: list = [user_id]
    if fmt:
        sql += " AND format = ?"
        params.append(fmt)
    if bracket is not None:
        sql += " AND bracket = ?"
        params.append(bracket)
    if filter:
        escaped = filter.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        sql += " AND (name LIKE ? ESCAPE '\\' OR card_names LIKE ? ESCAPE '\\')"
        params += [f"%{escaped}%"] * 2
    rows = db.fetch_all(sql, tuple(params))
    counts = _combo_counts({r[10] for r in rows})
    decks = [{**_summary(r), "combo_count": counts.get(r[10])} for r in rows]

    field = SORT_FIELDS[sort]
    key = (lambda d: d[field].casefold()) if field == "name" else (lambda d: d[field])
    # newest first among equals, and decks missing the value always go last
    decks.sort(key=lambda d: d["updated_at"], reverse=True)
    known = sorted(
        (d for d in decks if d[field] is not None), key=key, reverse=not ascending
    )
    decks = known + [d for d in decks if d[field] is None]
    total_pages = max(1, -(-len(decks) // size))
    # the last deck on a page may just have been deleted
    page = min(page, total_pages)
    return {
        "pageNumber": page,
        "pageSize": size,
        "totalResults": len(decks),
        "totalPages": total_pages,
        "data": decks[(page - 1) * size : page * size],
    }


def _combo_counts(hashes: set[str]) -> dict[str, int]:
    if not hashes or not db.cache.available:
        return {}
    try:
        rows = db.cache.fetch_all(
            "SELECT hash, combo_count FROM deck_snapshots "
            f"WHERE hash IN ({','.join('?' for _ in hashes)})",
            tuple(hashes),
        )
    except Exception:
        logger.exception("Could not look up combo counts")
        return {}
    return dict(rows)


def ensure_snapshot(source: str, id: str, content: Content) -> None:
    """Work out a saved deck's combos if nobody has yet. Runs after the response."""
    if not db.cache.available or not content.cards:
        return
    try:
        if content.hash in _combo_counts({content.hash}):
            return
        # combos are stored by card list, so the deck's identity isn't kept
        build_snapshot(
            DeckResponse.model_construct(
                source=source,
                id=id,
                meta=DeckMeta.model_construct(name=content.name),
                cards=content.cards,
                hash=content.hash,
            )
        )
    except Exception:
        logger.exception(f"Could not compute combos for saved deck {source}/{id}")


def combos(deck: dict) -> dict:
    """A pasted deck's combos: the stored ones, or worked out and stored now."""
    sql = "SELECT combos_json FROM deck_snapshots WHERE hash = ?"
    row = db.cache.fetch_one(sql, (deck["hash"],))
    if row is None:
        build_snapshot(
            DeckResponse.model_construct(
                cards=[ScryfallCard(**c) for c in deck["cards"]], hash=deck["hash"]
            )
        )
        row = db.cache.fetch_one(sql, (deck["hash"],))
    return db.unpack_json(row[0])
