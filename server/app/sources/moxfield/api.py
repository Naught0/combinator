import time
from datetime import datetime
from typing import Optional

import requests

from app.const import USER_AGENT
from app.logs import logger
from app.models.api import Deck
from app.util import normalize_format, parse_utc
from app.sources.moxfield import limiter
from app import db
from app.models.moxfield import MoxfieldUserSearchParams, UserDecksResponse

# v3, because v2 has no bracket fields
MOXFIELD_BASE_URL = "https://api2.moxfield.com/v3/decks/all/{}"


def _board_names(resp: dict, board: str) -> list[str]:
    cards = ((resp.get("boards") or {}).get(board) or {}).get("cards") or {}
    return [c["card"]["name"] for c in cards.values() if (c.get("card") or {}).get("name")]


def deck_from_moxfield(deck_id: str, resp: dict) -> Deck:
    main = resp.get("main") or {}
    fmt = normalize_format(resp.get("format"))
    return Deck(
        id=deck_id,
        source="moxfield",
        meta={
            "name": resp.get("name"),
            "author": resp["createdByUser"]["userName"],
            "url": resp["publicUrl"],
            "colors": [x.lower() for x in main.get("colors", [])],
            "format": fmt,
            "bracket": (
                (resp.get("bracket") or resp.get("autoBracket") or None)
                if fmt == "commander"
                else None
            ),
            "commanders": _board_names(resp, "commanders") or None,
        },
        # Every commander (so partners and backgrounds count), companions and
        # signature spells, plus the main deck. A single-commander deck has the
        # same card set as before, so its hash and stored combos stay valid.
        # Kept in this order: a saved deck's tile shows the first one's art.
        cards=list(
            dict.fromkeys(
                [
                    *([main["name"]] if main.get("name") else []),
                    *_board_names(resp, "commanders"),
                    *_board_names(resp, "companions"),
                    *_board_names(resp, "signatureSpells"),
                    *_board_names(resp, "mainboard"),
                    # TODO: Only add sideboard for non-EDH
                    *_board_names(resp, "sideboard"),
                ]
            )
        ),
    )


def get_moxfield_deck(deck_id: str) -> Deck:
    resp = _get_json(MOXFIELD_BASE_URL.format(deck_id), headers={"User-Agent": USER_AGENT})
    return deck_from_moxfield(deck_id, resp)


class MoxfieldError(Exception):
    pass


def _throttle() -> None:
    try:
        limiter.acquire()
    except limiter.RateLimitBusy as e:
        raise MoxfieldError("Moxfield requests are backed up, try again shortly") from e


class NoDecksFoundError(MoxfieldError):
    pass


class MoxfieldNotFoundError(MoxfieldError):
    pass


def _get_json(url: str, **kwargs) -> dict:
    """Throttled GET returning JSON; every failure becomes a MoxfieldError."""
    _throttle()
    try:
        resp = requests.get(url, timeout=15, **kwargs)
    except requests.RequestException as e:
        raise MoxfieldError(f"Could not reach Moxfield: {e}") from e
    if resp.status_code == 404:
        raise MoxfieldNotFoundError(url)
    if not resp.ok:
        raise MoxfieldError(f"Moxfield returned {resp.status_code}")
    try:
        return resp.json()
    except ValueError as e:
        raise MoxfieldError("Moxfield returned invalid JSON") from e


def moxfield_user_exists(user_name: str) -> bool:
    _throttle()
    try:
        resp = requests.get(
            f"https://api2.moxfield.com/v1/users/{user_name}",
            headers={"User-Agent": USER_AGENT},
            allow_redirects=True,
            timeout=10,
        )
    except requests.RequestException as e:
        raise MoxfieldError(f"Could not reach Moxfield: {e}") from e
    logger.info(
        f"Moxfield user lookup for {user_name}: "
        f"status={resp.status_code} final_url={resp.url}"
    )
    if resp.status_code == 404:
        return False
    if not resp.ok:
        raise MoxfieldError(f"Moxfield returned {resp.status_code} for {user_name}")
    return True


def get_moxfield_user_decks(params: MoxfieldUserSearchParams):
    try:
        payload = _get_json(
            "https://api2.moxfield.com/v2/decks/search",
            params=params.model_dump(by_alias=True, exclude_none=True),
            headers={
                "Content-Type": "application/json",
                "User-Agent": USER_AGENT,
            },
        )
        data = UserDecksResponse(**payload)
    except MoxfieldNotFoundError as e:
        raise NoDecksFoundError() from e
    except ValueError as e:
        raise MoxfieldError("Unexpected Moxfield response") from e

    if data.total_results == 0:
        if params.page_number == 1:
            raise NoDecksFoundError(
                f"User {params.author_user_names} does not have any decks"
            )

        raise NoDecksFoundError()

    return data


MAX_SORTED_DECKS = 100
LOCAL_SORT_TYPES = {"combos"}
# our sort names that Moxfield sorts itself, under a different name
MOXFIELD_SORT_NAMES = {"bracket": "deckBracket"}
LOGIN_SORT_TYPES = {"combos"}


_DECK_LIST_TTL_S = 300
_DECK_LIST_MAX_ENTRIES = 200
_deck_list_cache: dict[str, tuple[float, list, int]] = {}


def _fetch_decks_cached(fetch_params: MoxfieldUserSearchParams, max_decks: int):
    key = f"{max_decks}:{fetch_params.model_dump_json()}"
    now = time.monotonic()
    hit = _deck_list_cache.get(key)
    if hit and now - hit[0] < _DECK_LIST_TTL_S:
        return [d.model_copy() for d in hit[1]], hit[2]

    decks = []
    total_available = 0
    page = 1
    while len(decks) < max_decks:
        fetch_params.page_number = page
        try:
            data = get_moxfield_user_decks(fetch_params)
        except NoDecksFoundError:
            if page == 1:
                raise
            break
        total_available = data.total_results
        decks.extend(data.data)
        if page >= data.total_pages:
            break
        page += 1
    decks = decks[:max_decks]

    if len(_deck_list_cache) >= _DECK_LIST_MAX_ENTRIES:
        _deck_list_cache.clear()
    _deck_list_cache[key] = (now, decks, total_available)
    return [d.model_copy() for d in decks], total_available


def invalidate_user_list_cache(user_name: str) -> None:
    needle = user_name.lower()
    for key in [k for k in _deck_list_cache if needle in k.lower()]:
        _deck_list_cache.pop(key, None)


def iter_user_decks_by_update(user_name: str, max_decks: int = 1000):
    """Yield a user's decks newest-update first, one search request per 100 decks.

    The caller can stop iterating early (so unchanged tails cost no requests).
    Ordering is not trusted blindly: `ordered` on each item says whether every deck
    seen so far was in non-increasing update order, so a wrong sortType never makes
    an early stop unsafe.
    """
    page, seen = 1, 0
    prev: Optional[datetime] = None
    ordered = True
    while seen < max_decks:
        params = MoxfieldUserSearchParams(
            authorUserNames=[user_name],
            pageNumber=page,
            pageSize=100,
            sortType="updated",
            sortDirection="descending",
        )
        try:
            data = get_moxfield_user_decks(params)
        except NoDecksFoundError:
            return
        for deck in data.data:
            try:
                current = parse_utc(deck.last_updated_at_utc)
            except ValueError:
                ordered = False
            else:
                if prev is not None and current > prev:
                    ordered = False
                prev = current
            seen += 1
            yield deck, ordered
        if page >= data.total_pages:
            return
        page += 1


def get_moxfield_user_decks_sorted(
    params: MoxfieldUserSearchParams,
    user: Optional[dict] = None,
    max_decks: int = MAX_SORTED_DECKS,
    stored_decks: Optional[list] = None,
) -> UserDecksResponse:
    """Sort by combo count locally, since Moxfield can't.

    `stored_decks` is the user's whole stored catalog; without it the first
    `max_decks` come from Moxfield.
    """
    if stored_decks is not None:
        decks, total_available = list(stored_decks), len(stored_decks)
    else:
        fetch_params = params.model_copy(
            update={"sort_type": None, "page_number": 1, "page_size": 100}
        )
        decks, total_available = _fetch_decks_cached(fetch_params, max_decks)
    considered = len(decks)

    if params.sort_type in LOGIN_SORT_TYPES:
        stored: dict[str, Optional[int]] = {}
        ids = [d.public_id for d in decks]
        if user and ids and db.cache.available:
            placeholders = ",".join("?" for _ in ids)
            rows = db.cache.fetch_all(
                "SELECT deck_id, combo_count FROM deck_meta "
                f"WHERE source = 'moxfield' AND deck_id IN ({placeholders})",
                tuple(ids),
                row=tuple[str, Optional[int]],
            )
            stored = {r[0]: r[1] for r in rows}
        for d in decks:
            d.combo_count = stored.get(d.public_id)

    value = lambda d: d.combo_count

    reverse = params.sort_direction != "ascending"
    known = [d for d in decks if value(d) is not None]
    unknown = [d for d in decks if value(d) is None]
    known.sort(key=value, reverse=reverse)
    decks = known + unknown

    size = params.page_size or 12
    number = params.page_number or 1
    start = (number - 1) * size
    return UserDecksResponse(
        pageNumber=number,
        pageSize=size,
        totalResults=len(decks),
        totalPages=max(1, -(-len(decks) // size)),
        data=decks[start : start + size],
        considered=considered,
        totalAvailable=total_available,
    )
