from typing import Annotated, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from app import const, edhrec
from app.auth import require_cache
from app.card_list import MAX_CARDS

router = APIRouter(prefix="/api/edhrec")

CardName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class DeckCards(BaseModel):
    cards: list[CardName] = Field(min_length=1, max_length=MAX_CARDS)
    commanders: list[CardName] = Field(default_factory=list, max_length=2)
    # the deck's most important cards, to find articles about; each can cost a request
    focus: list[CardName] = Field(default_factory=list, max_length=2)


class Commander(BaseModel):
    name: str
    id: Optional[str]
    url: str
    rank: Optional[int]
    decks: int
    salt: Optional[float]
    # average number of cards of each type
    types: dict[str, int]


class PlayedCard(BaseModel):
    """A card on the commander's page, whether or not the deck has it."""

    id: Optional[str]
    name: str
    # part of the decks that could play it that do, 0 to 1
    share: Optional[float]
    synergy: Optional[float]


class SaltyCard(BaseModel):
    name: str
    salt: float


class Salt(BaseModel):
    # the deck's cards that have a score, saltiest first
    cards: list[SaltyCard]
    # every score we have, by lowercase front name; only the saltiest cards have one
    scores: dict[str, float]


class Article(BaseModel):
    url: str
    title: str
    author: Optional[str]
    excerpt: Optional[str]
    image: Optional[str]
    published_at: str
    # the deck's card that makes it relevant
    about: str


class DeckInsights(BaseModel):
    commander_status: Literal["found", "missing", "unavailable", "none"]
    commander: Optional[Commander]
    played: list[PlayedCard]
    salt: Salt
    articles: list[Article]
    pending: list[Literal["salt", "articles"]]


@router.get("/status")
def status():
    return {"enabled": const.EDHREC_ENABLED}


@router.post("/deck", response_model=DeckInsights, dependencies=[Depends(require_cache)])
def deck_insights(body: DeckCards):
    if not const.EDHREC_ENABLED:
        raise HTTPException(status_code=404, detail="EDHREC data is turned off")
    return edhrec.for_deck(body.cards, body.commanders, body.focus)
