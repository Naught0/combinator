"""Decks a logged-in user saved: links to a deck site, or lists they pasted."""

import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import NamedTuple, Optional

from app import db, deck_cache
from app.card_list import card_key, parse_card_list, unmatched_names
from app.deck_hash import card_hash
from app.logs import logger
from app.models.api import DeckMeta, DeckResponse, ScryfallCard, Source
from app.snapshots import SnapshotCounts, build_snapshot, load_deck
from app.sources.scryfall.api import get_scryfall_cards
from app.util import front_name, iso_utc, parse_utc

MAX_PER_USER = 500
PASTE = "paste"
# Saving a deck right after viewing it reuses the copy that view stored
REUSE_CACHED_FOR = timedelta(minutes=10)

NOW = "strftime('%Y-%m-%d %H:%M:%f', 'now')"


class SummaryRow(NamedTuple):
    id: str
    source: str
    deck_id: str
    name: str
    author: Optional[str]
    url: Optional[str]
    format: Optional[str]
    bracket: Optional[int]
    art: Optional[str]
    card_count: int
    hash: str
    created_at: str
    updated_at: str


class SavedDeckRow(NamedTuple):
    """SummaryRow plus a pasted list. NamedTuples can't extend each other."""

    id: str
    source: str
    deck_id: str
    name: str
    author: Optional[str]
    url: Optional[str]
    format: Optional[str]
    bracket: Optional[int]
    art: Optional[str]
    card_count: int
    hash: str
    created_at: str
    updated_at: str
    list_text: Optional[str]
    cards_json: Optional[str]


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
    row = db.fetch_one(
        "SELECT COUNT(*) FROM saved_decks WHERE user_id = ?", (user_id,), row=tuple[int]
    )
    return bool(row) and row[0] >= MAX_PER_USER


def find_linked(user_id: int, source: str, deck_id: str) -> Optional[str]:
    row = db.fetch_one(
        "SELECT id FROM saved_decks WHERE user_id = ? AND source = ? AND deck_id = ?",
        (user_id, source, deck_id),
        row=tuple[str],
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


def get(user_id: int, id: str) -> Optional[dict]:
    """One saved deck, with its text and cards when it is a pasted list."""
    row = db.fetch_one(
        f"SELECT {', '.join(SavedDeckRow._fields)} FROM saved_decks "
        "WHERE user_id = ? AND id = ?",
        (user_id, id),
        row=SavedDeckRow,
    )
    if not row:
        return None
    cards = db.unpack_json(row.cards_json) if row.cards_json else None
    return {
        **_summary(row),
        "hash": row.hash,
        "list": row.list_text,
        "cards": cards,
        "quantities": (
            _quantities(row.list_text, cards or []) if row.list_text is not None else None
        ),
    }


def _quantities(text: str, cards: list[dict]) -> dict[str, int]:
    """How many of each card a pasted list has, by the card's full name."""
    listed: dict[str, int] = {}
    for name, quantity in parse_card_list(text).items():
        listed[card_key(name)] = listed.get(card_key(name), 0) + quantity
    return {c["name"]: listed.get(card_key(c["name"]), 1) for c in cards}


def _summary(row: SummaryRow | SavedDeckRow) -> dict:
    return {
        "id": row.id,
        "source": row.source,
        "deck_id": row.deck_id,
        "name": row.name,
        "author": row.author,
        "url": row.url,
        "format": row.format,
        "bracket": row.bracket,
        "art": row.art,
        "card_count": row.card_count,
        "created_at": iso_utc(row.created_at),
        "updated_at": iso_utc(row.updated_at),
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
    sql = f"SELECT {', '.join(SummaryRow._fields)} FROM saved_decks WHERE user_id = ?"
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
    rows = db.fetch_all(sql, tuple(params), row=SummaryRow)
    counts = _snapshot_counts({r.hash for r in rows})
    decks = [
        {
            **_summary(r),
            "combo_count": counts[r.hash].combos_in(r.format) if r.hash in counts else None,
        }
        for r in rows
    ]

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


class SnapshotRow(NamedTuple):
    hash: str
    combo_count: int
    game_changer_count: int
    illegal_json: Optional[str]


def _snapshot_counts(hashes: set[str]) -> dict[str, SnapshotCounts]:
    if not hashes or not db.cache.available:
        return {}
    try:
        rows = db.cache.fetch_all(
            "SELECT hash, combo_count, game_changer_count, illegal_json FROM deck_snapshots "
            f"WHERE hash IN ({','.join('?' for _ in hashes)})",
            tuple(hashes),
            row=SnapshotRow,
        )
    except Exception:
        logger.exception("Could not look up combo counts")
        return {}
    return {r.hash: SnapshotCounts(*r[1:]) for r in rows}


def ensure_snapshot(source: str, id: str, content: Content) -> None:
    """Work out a saved deck's combos if nobody has yet. Runs after the response."""
    if not db.cache.available or not content.cards:
        return
    try:
        if content.hash in _snapshot_counts({content.hash}):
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
    row = db.cache.fetch_one(sql, (deck["hash"],), row=tuple[str])
    if row is None:
        build_snapshot(
            DeckResponse.model_construct(
                cards=[ScryfallCard(**c) for c in deck["cards"]], hash=deck["hash"]
            )
        )
        row = db.cache.fetch_one(sql, (deck["hash"],), row=tuple[str])
    return db.unpack_json(row[0])
