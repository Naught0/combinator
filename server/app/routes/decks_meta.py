import re
import time
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app import db
from app.auth import get_optional_user, require_user
from app.deck_hash import read_token
from app.logs import logger
from app.refresh import refresh_user
from app.sources.moxfield.api import MoxfieldError
from app.models.api import Source
from app.snapshots import build_snapshot, link_deck_meta, load_deck

router = APIRouter(prefix="/api")

RECOMPUTE_LIMIT = 10
RECOMPUTE_WINDOW_S = 60
MAX_META_IDS = 100
_recent: dict[int, list[float]] = {}
HASH_RE = re.compile(r"[0-9a-f]{64}")


def _check_rate_limit(user_id: int) -> None:
    now = time.monotonic()
    if len(_recent) > 1000:
        for uid in [u for u, ts in _recent.items() if not any(now - t < RECOMPUTE_WINDOW_S for t in ts)]:
            del _recent[uid]
    hits = [t for t in _recent.get(user_id, []) if now - t < RECOMPUTE_WINDOW_S]
    if len(hits) >= RECOMPUTE_LIMIT:
        _recent[user_id] = hits
        raise HTTPException(status_code=429, detail="Too many deck updates")
    hits.append(now)
    _recent[user_id] = hits


def _superseded(source: str, deck_id: str, hash: str, issued: datetime) -> bool:
    """True if the deck was linked to a different hash after this token was issued."""
    row = db.fetch_one(
        "SELECT card_hash, updated_at FROM deck_meta WHERE source = ? AND deck_id = ?",
        (source, deck_id),
    )
    if not row or row[0] == hash:
        return False
    try:
        updated = datetime.fromisoformat(row[1]).replace(tzinfo=timezone.utc)
    except ValueError:
        return False
    return updated > issued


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
    hash, issued = claim[2], claim[3]

    snap = db.fetch_one(
        "SELECT combo_count, game_changer_count FROM deck_snapshots WHERE hash = ? "
        "AND created_at > datetime('now', ?)",
        (hash, db.SNAPSHOT_TTL),
    )
    cached = snap is not None
    deck = None
    if snap is None:
        _check_rate_limit(user["id"])
        try:
            deck = load_deck(source, deck_id)
        except Exception:
            logger.exception(f"Error reading deck {source}/{deck_id} for meta")
            raise HTTPException(status_code=404, detail="Deck not found")
        if deck.hash != hash:
            raise HTTPException(status_code=409, detail="Deck changed, reload it")

        snap = build_snapshot(deck)

    if cached and _superseded(source, deck_id, hash, issued):
        raise HTTPException(status_code=409, detail="Deck changed, reload it")
    link_deck_meta(source, deck_id, hash, snap, deck)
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
    row = db.fetch_one(
        "SELECT combos_json FROM deck_snapshots WHERE hash = ? "
        "AND created_at > datetime('now', ?)",
        (hash, db.SNAPSHOT_TTL),
    )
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
        "SELECT deck_id, combo_count, game_changer_count FROM deck_meta "
        f"WHERE source = 'moxfield' AND deck_id IN ({placeholders})",
        tuple(ids),
    )
    return {
        r[0]: {"combo_count": r[1], "game_changer_count": r[2]}
        for r in rows
    }


@router.post("/user/moxfield/{user_name}/refresh")
def refresh_user_decks(user_name: str, user: dict = Depends(require_user)):
    """Cheap, cooldown-limited check for decks updated on Moxfield since we cached them."""
    if not db.is_configured():
        raise HTTPException(status_code=503, detail="Database not configured")
    _check_rate_limit(user["id"])
    try:
        return refresh_user(user_name.lower())
    except MoxfieldError:
        raise HTTPException(status_code=502, detail="Could not reach Moxfield")
    except Exception:
        logger.exception(f"Refresh failed for {user_name}")
        raise HTTPException(status_code=502, detail="Could not check Moxfield")
