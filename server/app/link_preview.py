"""What a shared deck link shows on Discord and the like, from stored data only."""

from typing import Optional

from app import db
from app.card_list import card_key
from app.models.api import DeckMeta, ScryfallCard
from app.saved_decks import cover_art


def deck_preview(source: str, deck_id: str) -> Optional[dict]:
    """The stored deck's title, summary and art, or None if we've never seen it.

    Never asks a deck site for anything, and doesn't count as someone using the
    deck, so crawlers can't keep a stored copy alive."""
    row = db.cache.fetch_one(
        "SELECT d.meta_json, d.cards_json, s.combo_count FROM deck_cache d "
        "LEFT JOIN deck_snapshots s ON s.hash = d.hash "
        "WHERE d.source = ? AND d.deck_id = ?",
        (source, deck_id),
    )
    if not row:
        return None
    meta = DeckMeta(**db.unpack_json(row[0]))
    cards = [ScryfallCard(**c) for c in db.unpack_json(row[1])]
    name = meta.name.strip() or "Untitled deck"
    author = meta.author.strip()
    return {
        "title": f"{name} by {author}" if author else name,
        "description": _summary(meta, row[2]),
        "image": _art(meta, cards),
    }


def _summary(meta: DeckMeta, combos: Optional[int]) -> Optional[str]:
    parts = []
    if meta.format:
        parts.append(meta.format.replace("_", " ").title())
    if meta.bracket:
        parts.append(f"Bracket {meta.bracket}")
    if combos is not None:
        parts.append(f"{combos or 'No'} combo{'' if combos == 1 else 's'}")
    return " · ".join(parts) or None


def _art(meta: DeckMeta, cards: list[ScryfallCard]) -> Optional[str]:
    leaders = {card_key(name) for name in meta.commanders or []}
    return cover_art(
        [c for c in cards if card_key(c.name) in leaders], meta.format
    ) or cover_art(cards, meta.format)
