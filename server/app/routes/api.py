from traceback import print_exc

import requests
import sentry_sdk
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Response

from app import catalog, db, deck_cache, list_cache
from app.auth import get_optional_user
from app.errors import deck_load_error, is_missing
from app.indexing import INDEX_MAX_DECKS, is_fully_indexed
from app.const import USER_AGENT
from app.logs import logger
from app.models.api import (
    CardSearchPayload,
    ComboSearchPayload,
    DeckResponse,
    ScryfallCard,
    ScryfallCardResponse,
    Source,
)
from app.models.commanders_spellbook import Results
from app.models.moxfield import MoxfieldUserSearchParams
from app.util import owner_key
from app.parse import parse_id_from_url, parse_source_from_url
from app.process import get_deck
from app.spellbook import fetch_combos
from app.sources.moxfield.api import (
    MoxfieldError,
    NoDecksFoundError,
    LOCAL_SORT_TYPES,
    MOXFIELD_SORT_NAMES,
    LOGIN_SORT_TYPES,
    MAX_SORTED_DECKS,
    get_moxfield_user_decks,
    get_moxfield_user_decks_sorted,
    moxfield_user_exists,
)
from app.sources.scryfall.api import get_scryfall_cards

router = APIRouter(prefix="/api")


@router.post("/combo", response_model=Results)
def combo_search(data: ComboSearchPayload):
    logger.info("Executing combo search")
    try:
        return fetch_combos(data)
    except (requests.RequestException, ValueError):
        logger.exception("Combo lookup failed")
        raise HTTPException(status_code=502, detail="Could not reach Commander Spellbook")


def _fetch_deck(source: Source, deck_id: str):
    """Load a deck from its source, keep a copy for later visitors, and drop it if it vanished."""
    try:
        deck = get_deck(source, deck_id)
    except Exception as e:
        sentry_sdk.capture_exception()
        logger.exception(f"Error loading deck {source}/{deck_id}")
        if is_missing(e):
            deck_cache.forget(source, deck_id)
        raise deck_load_error(e)
    deck_cache.store(deck)
    return deck


@router.get("/deck/{source}/{deck_id}", response_model=DeckResponse)
def read_deck(source: Source, deck_id: str):
    logger.info(f"Reading deck: {source}/{deck_id}")
    return _fetch_deck(source, deck_id)


@router.get("/deck/parse_url")
def parse_deck_url(url: str):
    logger.info(f"Parsing deck URL: {url}")
    source = parse_source_from_url(url)
    if source is None:
        logger.warning(f"Unknown source for URL: {url}")
        return Response("Unknown source", 404)

    try:
        id = parse_id_from_url(source, url)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    if id is None:
        logger.warning(f"Invalid/malformed URL: {url}")
        return Response("Invalid or malformed URL", 404)

    logger.info(f"Parsed URL successfully: source={source}, id={id}")
    return {"source": source, "id": id}


@router.get("/deck", response_model=DeckResponse)
def deck_search(url: str):
    logger.info(f"Searching deck with URL: {url}")
    source = parse_source_from_url(url)
    if source is None:
        logger.warning(f"Unknown source for URL: {url}")
        return Response("Unknown source", 404)

    try:
        deck_id = parse_id_from_url(source, url)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))

    return _fetch_deck(source, deck_id)


@router.head("/user/moxfield/{user_name}/exists")
def user_exists(user_name: str):
    logger.info(f"Received request: check moxfield user exists: {user_name}")
    headers = {"Cache-Control": "no-store, no-cache, must-revalidate, max-age=0"}

    if list_cache.knows_user(owner_key(user_name)):
        return Response(status_code=204, headers=headers)
    try:
        exists = moxfield_user_exists(user_name)
    except MoxfieldError as e:
        logger.warning(f"Moxfield lookup failed for {user_name}: {e}")
        return Response(str(e), status_code=502, headers=headers)

    if exists:
        logger.info(f"User {user_name} exists, returning 204")
        return Response(status_code=204, headers=headers)

    logger.warning(f"User {user_name} not found, returning 404")
    return Response("User not found", status_code=404, headers=headers)


def _stored_catalog(req: MoxfieldUserSearchParams, name: str):
    """The user's stored deck list for sorting, or None to ask Moxfield instead.

    Only used for the plain list: a title/card search or a bracket range is
    something Moxfield has to answer."""
    if (
        not db.cache.available
        or len(req.author_user_names or []) != 1
        or req.filter
        or req.min_bracket is not None
        or req.max_bracket is not None
        or not catalog.has_catalog(name, req.fmt)
    ):
        return None
    decks = catalog.load(name)
    if req.fmt and req.fmt != "any":
        decks = [d for d in decks if d.format == req.fmt]
    if req.show_illegal is False:
        decks = [d for d in decks if d.is_legal]
    return decks


def _with_combo_counts(response: dict) -> dict:
    """Add each listed deck's stored combo count, whatever the sort: it's the
    main thing people come here to see."""
    decks = response.get("data") or []
    ids = [d.get("publicId") for d in decks if d.get("publicId")]
    if not ids or not db.cache.available:
        return response
    try:
        rows = db.cache.fetch_all(
            "SELECT deck_id, combo_count FROM deck_meta WHERE source = 'moxfield' "
            f"AND deck_id IN ({','.join('?' for _ in ids)})",
            tuple(ids),
            row=tuple[str, Optional[int]],
        )
    except Exception:
        logger.exception("Could not look up combo counts")
        return response
    counts = {r[0]: r[1] for r in rows}
    for d in decks:
        d["combo_count"] = counts.get(d.get("publicId"))
    return response


@router.post("/user")
def user_search(
    req: MoxfieldUserSearchParams,
    live: bool = False,
    user: Optional[dict] = Depends(get_optional_user),
):
    """Moxfield-sorted lists answer from the database first (marked `cachedAt`);
    `?live=1` fetches from Moxfield and stores the result."""
    logger.info(f"Searching moxfield user decks: {req}")
    if req.sort_type in LOGIN_SORT_TYPES and user is None:
        raise HTTPException(status_code=401, detail="Login required for this sort")
    try:
        if req.sort_type in LOCAL_SORT_TYPES:
            name = owner_key(",".join(req.author_user_names or []))
            stored = _stored_catalog(req, name)
            if stored is not None:
                return get_moxfield_user_decks_sorted(req, user, stored_decks=stored)
            max_decks = (
                INDEX_MAX_DECKS
                if db.cache.available and is_fully_indexed(name)
                else MAX_SORTED_DECKS
            )
            return get_moxfield_user_decks_sorted(req, user, max_decks)
        if req.sort_type in MOXFIELD_SORT_NAMES:
            req = req.model_copy(
                update={"sort_type": MOXFIELD_SORT_NAMES[req.sort_type]}
            )
        if not live and (stored_list := list_cache.load(req)) is not None:
            return _with_combo_counts(stored_list)
        fresh = get_moxfield_user_decks(req).model_dump(by_alias=True, mode="json")
        list_cache.store(req, owner_key(",".join(req.author_user_names or [])), fresh)
        return _with_combo_counts(fresh)
    except NoDecksFoundError as e:
        logger.warning(f"No decks found for user {req.author_user_names}")
        raise HTTPException(status_code=404, detail=str(e))
    except MoxfieldError as e:
        logger.exception("Moxfield error occurred")
        print_exc()
        raise HTTPException(status_code=422, detail=str(e))


@router.post("/card/search")
def card_search(
    cards: CardSearchPayload,
) -> ScryfallCardResponse:
    logger.info(f"Executing card search for {len(cards.cards)} cards")
    return ScryfallCardResponse(
        cards=[ScryfallCard(**card) for card in get_scryfall_cards(cards.cards)],
    )
