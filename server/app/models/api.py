from typing import Literal

from pydantic import BaseModel, Field


class Card(BaseModel):
    card: str
    quantity: int


class ComboSearchPayload(BaseModel):
    main: list[Card]
    commanders: list[Card]


class DeckMeta(BaseModel):
    name: str
    author: str
    url: str
    colors: list[str]
    format: str | None = None
    bracket: int | None = None
    # None when the source doesn't say (or the stored copy is from before we asked)
    commanders: list[str] | None = None


Source = Literal["archidekt", "moxfield", "mtggoldfish"]


class Deck(BaseModel):
    source: Source
    id: str
    meta: DeckMeta
    cards: list[str]
    hash: str | None = None
    sig: str | None = None


class CardSearchPayload(BaseModel):
    cards: list[str]


class ScryfallCard(BaseModel):
    id: str
    oracle_text: str
    name: str
    image: str
    type: str
    game_changer: bool = False


class ScryfallCardResponse(BaseModel):
    cards: list[ScryfallCard]


class DeckResponse(Deck):
    cards: list[ScryfallCard]
