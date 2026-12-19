from datetime import datetime, timezone
from typing import Optional

from app import db
from app.models.api import Card, ComboSearchPayload, DeckResponse, Source
from app.process import get_deck
from app.spellbook import fetch_combos


def load_deck(source: Source, deck_id: str) -> DeckResponse:
    return DeckResponse.model_validate(get_deck(source, deck_id), from_attributes=True)


def build_snapshot(deck: DeckResponse) -> tuple[int, int]:
    """Compute and store the snapshot for a server-fetched deck; returns (combos, game changers)."""
    results = fetch_combos(
        ComboSearchPayload(
            commanders=[],
            main=[Card(card=c.name, quantity=1) for c in deck.cards],
        )
    )
    counts = (
        len(results.get("included", [])),
        sum(1 for c in deck.cards if c.game_changer),
    )
    db.execute(
        "INSERT OR REPLACE INTO deck_snapshots (hash, cards_json, combos_json, "
        "combo_count, game_changer_count) VALUES (?, ?, ?, ?, ?)",
        (
            deck.hash,
            db.pack_json([c.model_dump(mode="json") for c in deck.cards]),
            db.pack_json(results),
            counts[0],
            counts[1],
        ),
    )
    purge_expired()
    return counts


def purge_expired() -> None:
    """Real expiry for snapshots; the read-side TTL filter alone never frees storage."""
    db.execute(
        "DELETE FROM deck_snapshots WHERE created_at <= datetime('now', ?)",
        (db.SNAPSHOT_TTL,),
    )


def link_deck_meta(
    source: str,
    deck_id: str,
    hash: str,
    counts: tuple[int, int],
    deck: Optional[DeckResponse] = None,
    source_updated_at: Optional[str] = None,
    owner: Optional[str] = None,
    fetched_at: Optional[datetime] = None,
) -> None:
    db.execute(
        "INSERT INTO deck_meta (source, deck_id, card_hash, combo_count, "
        "game_changer_count, deck_name, deck_json, source_updated_at, owner, updated_at, "
        "index_error_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, datetime('now')), NULL) "
        "ON CONFLICT(source, deck_id) DO UPDATE SET card_hash = excluded.card_hash, "
        "combo_count = excluded.combo_count, "
        "game_changer_count = excluded.game_changer_count, "
        "deck_name = COALESCE(excluded.deck_name, deck_name), "
        "deck_json = COALESCE(excluded.deck_json, deck_json), "
        "source_updated_at = COALESCE(excluded.source_updated_at, source_updated_at), "
        "owner = COALESCE(excluded.owner, owner), "
        "updated_at = excluded.updated_at, index_error_at = NULL",
        (
            source,
            deck_id,
            hash,
            counts[0],
            counts[1],
            deck.meta.name if deck else None,
            db.pack_json(deck.meta.model_dump(mode="json")) if deck else None,
            source_updated_at,
            owner,
            fetched_at.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
            if fetched_at
            else None,
        ),
    )
