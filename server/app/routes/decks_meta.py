import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app import db
from app.auth import get_optional_user, require_user
from app.logs import logger
from app.models.api import Card, ComboSearchPayload, DeckResponse, Source
from app.process import get_deck
from app.routes.api import fetch_combos

router = APIRouter(prefix="/api")

RECOMPUTE_LIMIT = 10
RECOMPUTE_WINDOW_S = 60
MAX_META_IDS = 100
_recent: dict[int, list[float]] = {}


def _check_rate_limit(user_id: int) -> None:
    now = time.monotonic()
    hits = [t for t in _recent.get(user_id, []) if now - t < RECOMPUTE_WINDOW_S]
    if len(hits) >= RECOMPUTE_LIMIT:
        _recent[user_id] = hits
        raise HTTPException(status_code=429, detail="Too many deck updates")
    hits.append(now)
    _recent[user_id] = hits


class DeckMetaPayload(BaseModel):
    hash: str


@router.post("/deck/{source}/{deck_id}/meta")
def update_deck_meta(
    source: Source,
    deck_id: str,
    body: DeckMetaPayload,
    user: dict = Depends(require_user),
):
    if not db.is_configured():
        raise HTTPException(status_code=503, detail="Database not configured")

    row = db.fetch_one(
        "SELECT card_hash, combo_count, game_changer_count FROM deck_meta "
        "WHERE source = ? AND deck_id = ?",
        (source, deck_id),
    )
    if row and row[0] == body.hash and row[1] is not None:
        return {
            "combo_count": row[1],
            "game_changer_count": row[2] or 0,
            "hash": row[0],
            "cached": True,
        }

    _check_rate_limit(user["id"])
    try:
        deck = get_deck(source, deck_id)
    except Exception:
        logger.exception(f"Error reading deck {source}/{deck_id} for meta")
        raise HTTPException(status_code=404, detail="Deck not found")

    names = [c.name for c in deck.cards]
    results = fetch_combos(
        ComboSearchPayload(
            commanders=[], main=[Card(card=n, quantity=1) for n in names]
        )
    )
    combo_count = len(results.get("included", []))
    game_changer_count = sum(1 for c in deck.cards if c.game_changer)

    deck_payload = DeckResponse.model_validate(deck, from_attributes=True)
    db.execute(
        "INSERT INTO deck_meta (source, deck_id, card_hash, combo_count, "
        "game_changer_count, deck_name, deck_json, combos_json, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now')) "
        "ON CONFLICT(source, deck_id) DO UPDATE SET card_hash = excluded.card_hash, "
        "combo_count = excluded.combo_count, "
        "game_changer_count = excluded.game_changer_count, "
        "deck_name = excluded.deck_name, deck_json = excluded.deck_json, "
        "combos_json = excluded.combos_json, "
        "updated_at = excluded.updated_at",
        (
            source,
            deck_id,
            body.hash,
            combo_count,
            game_changer_count,
            deck.meta.name,
            db.pack_json(deck_payload.model_dump(mode="json")),
            db.pack_json(results),
        ),
    )
    return {
        "combo_count": combo_count,
        "game_changer_count": game_changer_count,
        "hash": body.hash,
        "cached": False,
    }


@router.get("/deck/{source}/{deck_id}/combos")
def stored_combos(source: Source, deck_id: str, hash: str):
    if not db.is_configured():
        raise HTTPException(status_code=404, detail="No stored combos")
    row = db.fetch_one(
        "SELECT card_hash, combos_json FROM deck_meta WHERE source = ? AND deck_id = ?",
        (source, deck_id),
    )
    if not row or row[0] != hash or not row[1]:
        raise HTTPException(status_code=404, detail="No stored combos")
    return db.unpack_json(row[1])


@router.get("/user/moxfield/{user_name}/meta")
def user_decks_meta(
    user_name: str,
    ids: list[str] = Query(default=[]),
    user: Optional[dict] = Depends(get_optional_user),
):
    if not db.is_configured() or not ids:
        return {}
    ids = ids[:MAX_META_IDS]
    placeholders = ",".join("?" for _ in ids)
    rows = db.fetch_all(
        "SELECT deck_id, combo_count, game_changer_count, bracket FROM deck_meta "
        f"WHERE source = 'moxfield' AND deck_id IN ({placeholders})",
        tuple(ids),
    )
    return {
        r[0]: {"combo_count": r[1], "game_changer_count": r[2], "bracket": r[3]}
        for r in rows
    }
