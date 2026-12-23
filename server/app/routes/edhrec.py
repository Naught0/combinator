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


class Theme(BaseModel):
    name: str
    url: str
    decks: int


class Commander(BaseModel):
    name: str
    id: Optional[str]
    url: str
    rank: Optional[int]
    decks: int
    salt: Optional[float]
    themes: list[Theme]
    # average number of cards of each type
    types: dict[str, int]


class Suggestion(BaseModel):
    id: Optional[str]
    name: str
    type: Optional[str]
    lists: list[Literal["new", "top", "lift"]]
    decks: int
    # part of the decks that could play it that do, 0 to 1
    share: Optional[float]
    synergy: Optional[float]
    lift: Optional[float]
    salt: Optional[float]


class SaltyCard(BaseModel):
    name: str
    salt: float
    rank: int


class Salt(BaseModel):
    cards: list[SaltyCard]
    # how many of the saltiest cards we know; others have no score here
    ranked: int


class Article(BaseModel):
    url: str
    title: str
    author: Optional[str]
    excerpt: Optional[str]
    image: Optional[str]
    published_at: str
    about_commander: bool
    mentions: list[str]
    mention_count: int


class DeckInsights(BaseModel):
    commander_status: Literal["found", "missing", "unavailable", "none"]
    commander: Optional[Commander]
    deck_size: int
    in_common: int
    suggestions: list[Suggestion]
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
    return edhrec.for_deck(body.cards, body.commanders)
