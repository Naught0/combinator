from typing import Annotated, Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from app import db, saved_decks
from app.auth import require_db, require_user
from app.card_list import MAX_CARDS, card_key, parse_card_list, set_quantities
from app.const import SPELLBOOK_FORMATS
from app.errors import deck_load_error
from app.logs import logger
from app.models.api import ScryfallCard, Source
from app.models.commanders_spellbook import Results
from app.parse import parse_id_from_url, parse_source_from_url
from app.routes.decks_meta import _check_rate_limit

router = APIRouter(prefix="/api/me/decks", dependencies=[Depends(require_db)])


# Cards are changed one click at a time, and most changes only touch the database
CARD_EDITS_PER_MINUTE = 120
MAX_LIST_LENGTH = 60_000


def _known_format(value: Optional[str]) -> Optional[str]:
    if value and value not in SPELLBOOK_FORMATS:
        raise ValueError("Unknown format")
    return value or None


DeckName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
]
DeckFormat = Annotated[Optional[str], AfterValidator(_known_format)]


class PastedDeck(BaseModel):
    name: DeckName
    list: str = Field(max_length=MAX_LIST_LENGTH)
    format: DeckFormat = None


class DeckChange(BaseModel):
    """Only the fields sent are changed."""

    name: Optional[DeckName] = None
    format: DeckFormat = None
    # card name -> how many there should be; 0 takes it out
    cards: dict[
        Annotated[str, StringConstraints(pattern=r"^[^\r\n]{1,200}$")],
        Annotated[int, Field(ge=0, le=999)],
    ] = Field(default_factory=dict, max_length=200)


class LinkedDeck(BaseModel):
    source: Source
    deck_id: str = Field(min_length=1, max_length=200, pattern=r"^[^/?#\\]+$")


class DeckUrl(BaseModel):
    url: str = Field(min_length=1, max_length=500)


def _link_from_url(url: str) -> LinkedDeck:
    source = parse_source_from_url(url)
    try:
        deck_id = parse_id_from_url(source, url.strip().rstrip("/")) if source else None
        return LinkedDeck(source=source, deck_id=deck_id)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="That isn't a Moxfield, Archidekt or MTGGoldfish deck link",
        )


def _load_linked(link: LinkedDeck, fresh: bool = False) -> saved_decks.Content:
    try:
        return saved_decks.linked_content(link.source, link.deck_id, fresh=fresh)
    except Exception as e:
        logger.exception(f"Could not load {link.source}/{link.deck_id} to save it")
        raise deck_load_error(e)


def _load_pasted(body: PastedDeck, user: dict) -> tuple[saved_decks.Content, list[str]]:
    quantities = parse_card_list(body.list)
    if not quantities:
        raise HTTPException(status_code=400, detail="The list has no cards in it")
    if len(quantities) > MAX_CARDS:
        raise HTTPException(
            status_code=400, detail=f"Lists can have up to {MAX_CARDS} different cards"
        )
    try:
        content, unmatched = saved_decks.pasted_content(
            body.name, user["username"], body.format, body.list, quantities
        )
    except Exception:
        logger.exception("Card lookup for a pasted list failed")
        raise HTTPException(status_code=502, detail="Could not look up the cards, try again")
    if not content.cards:
        raise HTTPException(status_code=400, detail="No cards in the list were recognized")
    return content, unmatched


def _owned(user: dict, id: str) -> dict:
    deck = saved_decks.get(user["id"], id)
    if deck is None:
        raise HTTPException(status_code=404, detail="Deck not found")
    return deck


@router.get("")
def list_decks(
    filter: str = Query(default="", max_length=200),
    fmt: str = "any",
    bracket: Optional[int] = None,
    sort: Literal["created", "updated", "name", "bracket", "combos"] = Query(
        default="updated", alias="sortType"
    ),
    direction: Literal["ascending", "descending"] = Query(
        default="descending", alias="sortDirection"
    ),
    page: int = Query(default=1, ge=1, alias="pageNumber"),
    size: int = Query(default=12, ge=1, le=100, alias="pageSize"),
    user: dict = Depends(require_user),
):
    return saved_decks.search(
        user["id"],
        filter=filter.strip(),
        fmt=None if fmt == "any" else fmt,
        bracket=bracket,
        sort=sort,
        ascending=direction == "ascending",
        page=page,
        size=size,
    )


@router.get("/lookup")
def lookup_deck(source: Source, deck_id: str, user: dict = Depends(require_user)):
    """The saved id of a linked deck, or null if the user hasn't saved it."""
    return {"id": saved_decks.find_linked(user["id"], source, deck_id)}


@router.post("", status_code=201)
def save_deck(
    body: PastedDeck | LinkedDeck | DeckUrl,
    tasks: BackgroundTasks,
    user: dict = Depends(require_user),
):
    _check_rate_limit(user["id"], "saved-decks")
    if isinstance(body, DeckUrl):
        body = _link_from_url(body.url)
    linked = isinstance(body, LinkedDeck)
    existing = (
        saved_decks.find_linked(user["id"], body.source, body.deck_id) if linked else None
    )
    if not existing and saved_decks.is_full(user["id"]):
        raise HTTPException(
            status_code=409,
            detail=f"You can save up to {saved_decks.MAX_PER_USER} decks. Delete one first",
        )
    unmatched: list[str] = []
    if linked:
        source, deck_id = body.source, body.deck_id
        content = _load_linked(body)
    else:
        source, deck_id = saved_decks.PASTE, None
        content, unmatched = _load_pasted(body, user)
    id = saved_decks.insert(user["id"], source, deck_id, content)
    tasks.add_task(saved_decks.ensure_snapshot, source, id, content)
    return {"id": id, "name": content.name, "unmatched": unmatched}


@router.get("/{id}")
def read_deck(id: str, user: dict = Depends(require_user)):
    return _owned(user, id)


@router.put("/{id}")
def edit_deck(
    id: str, body: PastedDeck, tasks: BackgroundTasks, user: dict = Depends(require_user)
):
    if _owned(user, id)["source"] != saved_decks.PASTE:
        raise HTTPException(
            status_code=409, detail="Edit this deck where it's hosted, then resync it"
        )
    _check_rate_limit(user["id"], "saved-decks")
    content, unmatched = _load_pasted(body, user)
    saved_decks.update(user["id"], id, content)
    tasks.add_task(saved_decks.ensure_snapshot, saved_decks.PASTE, id, content)
    return {"id": id, "name": content.name, "unmatched": unmatched}


@router.patch("/{id}")
def change_deck(id: str, body: DeckChange, user: dict = Depends(require_user)):
    """Rename a pasted deck, set its format, or change how many of a card it has."""
    deck = _owned(user, id)
    if deck["source"] != saved_decks.PASTE:
        raise HTTPException(
            status_code=409, detail="Edit this deck where it's hosted, then resync it"
        )
    _check_rate_limit(user["id"], "saved-deck-cards", CARD_EDITS_PER_MINUTE)
    text = set_quantities(deck["list"], body.cards) if body.cards else deck["list"]
    quantities = parse_card_list(text)
    if not quantities:
        raise HTTPException(status_code=400, detail="A deck needs at least one card")
    if len(quantities) > MAX_CARDS or len(text) > MAX_LIST_LENGTH:
        raise HTTPException(status_code=400, detail="The deck has too many cards")
    had = {card_key(c["name"]) for c in deck["cards"]}
    added = [n for n, count in body.cards.items() if count and card_key(n) not in had]
    try:
        content, unmatched = saved_decks.pasted_content(
            body.name or deck["name"],
            deck["author"],
            body.format if "format" in body.model_fields_set else deck["format"],
            text,
            quantities,
            known=[ScryfallCard(**c) for c in deck["cards"]],
            lookup=added,
        )
    except Exception:
        logger.exception("Card lookup for a deck change failed")
        raise HTTPException(status_code=502, detail="Could not look up the cards, try again")
    missing = [n for n in added if n in unmatched]
    if missing:
        raise HTTPException(status_code=400, detail=f"No card called {missing[0]}")
    if not content.cards:
        raise HTTPException(status_code=400, detail="A deck needs at least one card")
    saved_decks.update(user["id"], id, content)
    return _owned(user, id)


@router.get("/{id}/combos", response_model=Results)
def deck_combos(id: str, hash: str, user: dict = Depends(require_user)):
    """`hash` is the card list being shown, so a deck edited since isn't mixed up."""
    deck = _owned(user, id)
    if deck["source"] != saved_decks.PASTE or deck["hash"] != hash:
        raise HTTPException(status_code=409, detail="The deck changed")
    if not db.cache.available:
        raise HTTPException(status_code=503, detail="Cache database unavailable")
    try:
        return saved_decks.combos(deck)
    except Exception:
        logger.exception(f"Could not compute combos for saved deck {id}")
        raise HTTPException(status_code=502, detail="Could not reach Commander Spellbook")


@router.post("/{id}/sync")
def sync_deck(id: str, tasks: BackgroundTasks, user: dict = Depends(require_user)):
    """Fetch a linked deck from its source again. The saved copy stays if that fails."""
    deck = _owned(user, id)
    if deck["source"] == saved_decks.PASTE:
        raise HTTPException(status_code=409, detail="Pasted lists have nothing to sync with")
    _check_rate_limit(user["id"], "saved-decks")
    link = LinkedDeck(source=deck["source"], deck_id=deck["deck_id"])
    content = _load_linked(link, fresh=True)
    saved_decks.update(user["id"], id, content)
    tasks.add_task(saved_decks.ensure_snapshot, link.source, id, content)
    return {"id": id, "name": content.name, "changed": content.hash != deck["hash"]}


@router.delete("/{id}", status_code=204)
def delete_deck(id: str, user: dict = Depends(require_user)):
    saved_decks.delete(user["id"], id)
