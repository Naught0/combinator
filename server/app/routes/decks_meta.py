import re
import threading
import time
from datetime import datetime, timezone
from typing import NamedTuple, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel

from app import db, deck_cache
from app.auth import require_cache, require_db, require_user
from app.deck_hash import read_token
from app.errors import deck_load_error, is_missing
from app.logs import logger
from app.util import USER_NAME_RE, iso_utc, owner_key, parse_utc
from app.refresh import refresh_user
from app.sources.moxfield import limiter
from app.sources.moxfield.api import MoxfieldError
from app.models.api import DeckResponse, Source
from app.link_preview import deck_preview
from app.models.commanders_spellbook import Results
from app.snapshots import SnapshotCounts, build_snapshot, link_deck_meta, load_deck

router = APIRouter(prefix="/api")

RECOMPUTE_LIMIT = 10
RECOMPUTE_WINDOW_S = 60
MAX_META_IDS = 100
_recent: dict[tuple[str, int], list[float]] = {}
HASH_RE = re.compile(r"[0-9a-f]{64}")


_recent_lock = threading.Lock()


def _check_rate_limit(
    user_id: int, bucket: str = "meta", limit: int = RECOMPUTE_LIMIT
) -> None:
    with _recent_lock:
        _check_locked(user_id, bucket, limit)


def _check_locked(user_id: int, bucket: str, limit: int) -> None:
    now = time.monotonic()
    if len(_recent) > 1000:
        for key in [
            k
            for k, ts in _recent.items()
            if not any(now - t < RECOMPUTE_WINDOW_S for t in ts)
        ]:
            del _recent[key]
    hits = [t for t in _recent.get((bucket, user_id), []) if now - t < RECOMPUTE_WINDOW_S]
    if len(hits) >= limit:
        _recent[(bucket, user_id)] = hits
        raise HTTPException(status_code=429, detail="Too many requests, slow down")
    hits.append(now)
    _recent[(bucket, user_id)] = hits


DECK_REFRESH_COOLDOWN_S = 120
_refreshed_at: dict[int, float] = {}


def _take_refresh_cooldown(user_id: int) -> None:
    now = time.monotonic()
    with _recent_lock:
        last = _refreshed_at.get(user_id)
        if last is not None and now - last < DECK_REFRESH_COOLDOWN_S:
            wait = int(DECK_REFRESH_COOLDOWN_S - (now - last)) + 1
            raise HTTPException(
                status_code=429,
                detail="Try again in a little while",
                headers={"Retry-After": str(wait)},
            )
        if len(_refreshed_at) > 1000:
            for uid in [
                u for u, t in _refreshed_at.items() if now - t >= DECK_REFRESH_COOLDOWN_S
            ]:
                del _refreshed_at[uid]
        _refreshed_at[user_id] = now


def _release_refresh_cooldown(user_id: int) -> None:
    with _recent_lock:
        _refreshed_at.pop(user_id, None)


def _superseded(source: str, deck_id: str, hash: str, issued: datetime) -> bool:
    """True if the deck was linked to a different hash after this token was issued."""
    row = db.cache.fetch_one(
        "SELECT card_hash, updated_at FROM deck_meta WHERE source = ? AND deck_id = ?",
        (source, deck_id),
        row=tuple[Optional[str], str],
    )
    if not row or row[0] == hash:
        return False
    try:
        return parse_utc(row[1]) > issued
    except ValueError:
        return False


class DeckMetaPayload(BaseModel):
    sig: str


@router.post(
    "/deck/{source}/{deck_id}/meta",
    dependencies=[Depends(require_db), Depends(require_cache)],
)
def update_deck_meta(
    source: Source,
    deck_id: str,
    body: DeckMetaPayload,
    user: dict = Depends(require_user),
):
    claim = read_token(body.sig)
    if claim is None or claim[:2] != (source, deck_id):
        raise HTTPException(status_code=400, detail="Invalid deck signature")
    hash, issued = claim[2], claim[3]

    snap = db.cache.fetch_one(
        "SELECT combo_count, game_changer_count, illegal_json FROM deck_snapshots "
        "WHERE hash = ?",
        (hash,),
        row=SnapshotCounts,
    )
    cached = snap is not None
    deck = None
    fetched_at = issued
    if snap is None:
        _check_rate_limit(user["id"])
        fetched_at = datetime.now(timezone.utc)
        try:
            deck = load_deck(source, deck_id)
        except Exception as e:
            logger.exception(f"Error reading deck {source}/{deck_id} for meta")
            raise deck_load_error(e)
        if deck.hash != hash:
            raise HTTPException(status_code=409, detail="Deck changed, reload it")
        try:
            snap = build_snapshot(deck)
        except Exception:
            logger.exception(f"Error building snapshot for {source}/{deck_id}")
            raise HTTPException(status_code=502, detail="Could not compute combos")

    if cached and _superseded(source, deck_id, hash, issued):
        raise HTTPException(status_code=409, detail="Deck changed, reload it")
    combo_count = link_deck_meta(source, deck_id, hash, snap, deck, fetched_at=fetched_at)
    return {
        "combo_count": combo_count,
        "game_changer_count": snap.game_changer_count,
        "hash": hash,
        "cached": cached,
    }


@router.post(
    "/deck/{source}/{deck_id}/refresh",
    response_model=DeckResponse,
    dependencies=[Depends(require_db), Depends(require_cache)],
)
def refresh_deck(source: Source, deck_id: str, user: dict = Depends(require_user)):
    """Re-fetch a deck and recompute its combos on demand, once per account cooldown."""
    _take_refresh_cooldown(user["id"])
    try:
        with limiter.bulk_mode():
            deck = load_deck(source, deck_id)
            counts = build_snapshot(deck)
    except Exception as e:
        _release_refresh_cooldown(user["id"])
        logger.exception(f"Manual refresh failed for {source}/{deck_id}")
        if is_missing(e):
            deck_cache.forget(source, deck_id)
        raise deck_load_error(e)
    link_deck_meta(
        source, deck_id, deck.hash, counts, deck, fetched_at=datetime.now(timezone.utc)
    )
    deck_cache.store(deck)
    return deck


@router.get("/deck/{source}/{deck_id}/cached")
def cached_deck(source: Source, deck_id: str):
    """Last stored copy of a deck for instant first paint; the live fetch confirms it."""
    cached = deck_cache.load(source, deck_id) if db.cache.available else None
    if cached is None:
        raise HTTPException(status_code=404, detail="No cached deck")
    return {**cached, "cached_at": iso_utc(cached.pop("fetched_at"))}


@router.get("/deck/{source}/{deck_id}/link-preview")
def link_preview(source: Source, deck_id: str):
    """What a deck's link shows when shared. Called by the site's Cloudflare
    function (frontend/functions/deck), which puts it in the page's tags."""
    preview = deck_preview(source, deck_id) if db.cache.available else None
    if preview is None:
        raise HTTPException(status_code=404, detail="No stored deck")
    return preview


# Stored raw from Commander Spellbook; shaped like POST /api/combo on the way out
@router.get("/combos/{hash}", response_model=Results)
def stored_combos(hash: str):
    if not HASH_RE.fullmatch(hash) or not db.cache.available:
        raise HTTPException(status_code=404, detail="No stored combos")
    row = db.cache.fetch_one(
        "SELECT combos_json FROM deck_snapshots WHERE hash = ?",
        (hash,),
        row=tuple[str],
    )
    if not row:
        raise HTTPException(status_code=404, detail="No stored combos")
    return db.unpack_json(row[0])


class DeckCounts(NamedTuple):
    deck_id: str
    combo_count: Optional[int]
    game_changer_count: Optional[int]


@router.get("/user/moxfield/{user_name}/meta")
def user_decks_meta(user_name: str, ids: list[str] = Query(default=[])):
    if not db.cache.available or not ids:
        return {}
    ids = ids[:MAX_META_IDS]
    placeholders = ",".join("?" for _ in ids)
    rows = db.cache.fetch_all(
        "SELECT deck_id, combo_count, game_changer_count FROM deck_meta "
        f"WHERE source = 'moxfield' AND deck_id IN ({placeholders})",
        tuple(ids),
        row=DeckCounts,
    )
    return {
        r.deck_id: {"combo_count": r.combo_count, "game_changer_count": r.game_changer_count}
        for r in rows
    }


@router.post(
    "/user/moxfield/{user_name}/refresh",
    dependencies=[Depends(require_db), Depends(require_cache)],
)
def refresh_user_decks(user_name: str, user: dict = Depends(require_user)):
    """Cheap, cooldown-limited check for decks updated on Moxfield since we cached them."""
    if not USER_NAME_RE.fullmatch(user_name):
        raise HTTPException(status_code=404, detail="User not found")
    _check_rate_limit(user["id"], "refresh")
    try:
        return refresh_user(owner_key(user_name))
    except MoxfieldError:
        raise HTTPException(status_code=502, detail="Could not reach Moxfield")
    except Exception:
        logger.exception(f"Refresh failed for {user_name}")
        raise HTTPException(status_code=502, detail="Could not check Moxfield")
