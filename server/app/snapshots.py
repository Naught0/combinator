from datetime import datetime, timezone
from typing import NamedTuple, Optional

from app import db, deck_cache
from app.legality import count_illegal, legal_count
from app.models.api import Card, ComboSearchPayload, DeckResponse, Source
from app.process import get_deck
from app.spellbook import fetch_combos


class SnapshotCounts(NamedTuple):
    # Every combo, whatever the format
    combo_count: int
    game_changer_count: int
    illegal_json: Optional[str]

    def combos_in(self, format: Optional[str]) -> int:
        """The combos legal in a format, which is how many a deck's page shows."""
        return legal_count(self.combo_count, self.illegal_json, format)


def load_deck(source: Source, deck_id: str) -> DeckResponse:
    """Fetch a deck from its host and keep the copy, so its page paints from the
    database for anyone later (scans and change checks included)."""
    deck = DeckResponse.model_validate(get_deck(source, deck_id), from_attributes=True)
    deck_cache.store(deck)
    return deck


def build_snapshot(deck: DeckResponse) -> SnapshotCounts:
    """Compute and store the snapshot for a server-fetched deck."""
    results = fetch_combos(
        ComboSearchPayload(
            commanders=[],
            main=[Card(card=c.name, quantity=1) for c in deck.cards],
        )
    )
    counts = SnapshotCounts(
        combo_count=len(results.get("included", [])),
        game_changer_count=sum(1 for c in deck.cards if c.game_changer),
        illegal_json=count_illegal(results),
    )
    db.cache.execute(
        "INSERT OR REPLACE INTO deck_snapshots (hash, cards_json, combos_json, "
        "combo_count, game_changer_count, illegal_json) VALUES (?, ?, ?, ?, ?, ?)",
        (
            deck.hash,
            db.pack_json([c.model_dump(mode="json") for c in deck.cards]),
            db.pack_json(results),
            *counts,
        ),
    )
    return counts


def link_deck_meta(
    source: str,
    deck_id: str,
    hash: str,
    counts: SnapshotCounts,
    deck: Optional[DeckResponse] = None,
    source_updated_at: Optional[str] = None,
    owner: Optional[str] = None,
    fetched_at: Optional[datetime] = None,
) -> int:
    """Record a deck's card list and counts; returns its combos legal in its format."""
    format = deck.meta.format if deck else deck_cache.load_format(source, deck_id)
    combo_count = counts.combos_in(format)
    db.cache.execute(
        "INSERT INTO deck_meta (source, deck_id, card_hash, combo_count, "
        "game_changer_count, deck_name, source_updated_at, owner, updated_at, "
        "index_error_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), NULL) "
        "ON CONFLICT(source, deck_id) DO UPDATE SET card_hash = excluded.card_hash, "
        "combo_count = excluded.combo_count, "
        "game_changer_count = excluded.game_changer_count, "
        "deck_name = COALESCE(excluded.deck_name, deck_name), "
        "source_updated_at = COALESCE(excluded.source_updated_at, source_updated_at), "
        "owner = COALESCE(excluded.owner, owner), "
        "updated_at = excluded.updated_at, index_error_at = NULL",
        (
            source,
            deck_id,
            hash,
            combo_count,
            counts.game_changer_count,
            deck.meta.name if deck else None,
            source_updated_at,
            owner,
            fetched_at.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
            if fetched_at
            else None,
        ),
    )
    return combo_count
