import re
import time
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app import db
from app.auth import get_optional_user, require_user
from app.deck_hash import read_token
from app.logs import logger
from app.models.api import Card, ComboSearchPayload, DeckResponse, Source
from app.process import get_deck
from app.routes.api import fetch_combos

router = APIRouter(prefix="/api")

RECOMPUTE_LIMIT = 10
RECOMPUTE_WINDOW_S = 60
MAX_META_IDS = 100
_recent: dict[int, list[float]] = {}
HASH_RE = re.compile(r"[0-9a-f]{64}")


def _check_rate_limit(user_id: int) -> None:
    now = time.monotonic()
    hits = [t for t in _recent.get(user_id, []) if now - t < RECOMPUTE_WINDOW_S]
    if len(hits) >= RECOMPUTE_LIMIT:
        _recent[user_id] = hits
        raise HTTPException(status_code=429, detail="Too many deck updates")
    hits.append(now)
    _recent[user_id] = hits


class DeckMetaPayload(BaseModel):
    sig: str


@router.post("/deck/{source}/{deck_id}/meta")
def update_deck_meta(
    source: Source,
    deck_id: str,
    body: DeckMetaPayload,
    user: dict = Depends(require_user),
):
    if not db.is_configured():
        raise HTTPException(status_code=503, detail="Database not configured")

    claim = read_token(body.sig)
    if claim is None or claim[:2] != (source, deck_id):
        raise HTTPException(status_code=400, detail="Invalid deck signature")
    hash = claim[2]

    snap = db.fetch_one(
        "SELECT combo_count, game_changer_count FROM deck_snapshots WHERE hash = ?",
        (hash,),
    )
    cached = snap is not None
    deck = None
    if snap is None:
        _check_rate_limit(user["id"])
        try:
            deck = DeckResponse.model_validate(
                get_deck(source, deck_id), from_attributes=True
            )
        except Exception:
            logger.exception(f"Error reading deck {source}/{deck_id} for meta")
            raise HTTPException(status_code=404, detail="Deck not found")
        if deck.hash != hash:
            raise HTTPException(status_code=409, detail="Deck changed, reload it")

        results = fetch_combos(
            ComboSearchPayload(
                commanders=[],
                main=[Card(card=c.name, quantity=1) for c in deck.cards],
            )
        )
        snap = (
            len(results.get("included", [])),
            sum(1 for c in deck.cards if c.game_changer),
        )
        db.execute(
            "INSERT OR IGNORE INTO deck_snapshots (hash, cards_json, combos_json, "
            "combo_count, game_changer_count) VALUES (?, ?, ?, ?, ?)",
            (
                hash,
                db.pack_json([c.model_dump(mode="json") for c in deck.cards]),
                db.pack_json(results),
                snap[0],
                snap[1],
            ),
        )

    meta = deck.meta.model_dump(mode="json") if deck else None
    db.execute(
        "INSERT INTO deck_meta (source, deck_id, card_hash, combo_count, "
        "game_changer_count, deck_name, deck_json, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now')) "
        "ON CONFLICT(source, deck_id) DO UPDATE SET card_hash = excluded.card_hash, "
        "combo_count = excluded.combo_count, "
        "game_changer_count = excluded.game_changer_count, "
        "deck_name = COALESCE(excluded.deck_name, deck_name), "
        "deck_json = COALESCE(excluded.deck_json, deck_json), "
        "combos_json = NULL, updated_at = excluded.updated_at",
        (
            source,
            deck_id,
            hash,
            snap[0],
            snap[1],
            deck.meta.name if deck else None,
            db.pack_json(meta) if meta else None,
        ),
    )
    return {
        "combo_count": snap[0],
        "game_changer_count": snap[1],
        "hash": hash,
        "cached": cached,
    }


@router.get("/combos/{hash}")
def stored_combos(hash: str):
    if not HASH_RE.fullmatch(hash) or not db.is_configured():
        raise HTTPException(status_code=404, detail="No stored combos")
    row = db.fetch_one("SELECT combos_json FROM deck_snapshots WHERE hash = ?", (hash,))
    if not row:
        raise HTTPException(status_code=404, detail="No stored combos")
    return db.unpack_json(row[0])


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
