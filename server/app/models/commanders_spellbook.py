from __future__ import annotations

from functools import lru_cache
from typing import Annotated, Any, List
from uuid import UUID

from pydantic import (
    BaseModel,
    BeforeValidator,
    Field,
    ValidationError,
    computed_field,
    field_validator,
)

from app.logs import logger


@lru_cache
def _warn_once(model: str, field: str) -> None:
    logger.warning(f"Commander Spellbook sent an unexpected {model}.{field}; using the default")


class Lenient(BaseModel):
    """Commander Spellbook changes without notice. A field with a default falls back
    to it when the value is missing, null or malformed; a field without one is
    something a combo makes no sense without, so it still fails."""

    @field_validator("*", mode="wrap")
    @classmethod
    def _fall_back(cls, value, handler, info):
        try:
            return handler(value)
        except ValidationError:
            field = cls.model_fields[info.field_name]
            if field.is_required():
                raise
            if value is not None:
                _warn_once(cls.__name__, info.field_name)
            return field.get_default(call_default_factory=True)


class IncludeOrOf(Lenient):
    id: int | None = None


class Card(Lenient):
    id: int | None = None
    name: str
    spoiler: bool | None = None
    oracleId: UUID | None = None


class Use(Lenient):
    card: Card | None
    quantity: int = 1
    zoneLocations: List[str] | None = None
    exileCardState: str | None = None
    mustBeCommander: bool | None = None
    libraryCardState: str | None = None
    graveyardCardState: str | None = None
    battlefieldCardState: str | None = None


class Prices(Lenient):
    tcgplayer: str | None = None
    cardmarket: str | None = None
    cardkingdom: str | None = None


class Feature(Lenient):
    id: int
    name: str
    uncountable: bool | None = None


class Produce(Lenient):
    feature: Feature
    quantity: int = 1


class Template(Lenient):
    id: int
    name: str
    scryfallApi: str | None = None
    scryfallQuery: str | None = None


class Require(Lenient):
    quantity: int = 1
    template: Template | None
    zoneLocations: List[str] | None = None
    exileCardState: str | None = None
    mustBeCommander: bool | None = None
    libraryCardState: str | None = None
    graveyardCardState: str | None = None
    battlefieldCardState: str | None = None


class Legalities(Lenient):
    brawl: bool | None = None
    predh: bool | None = None
    legacy: bool | None = None
    modern: bool | None = None
    pauper: bool | None = None
    pioneer: bool | None = None
    vintage: bool | None = None
    standard: bool | None = None
    commander: bool | None = None
    oathbreaker: bool | None = None
    pauperCommander: bool | None = None
    pauperCommanderMain: bool | None = None


def _null_as_empty(value: Any) -> Any:
    return [] if value is None else value


class IncludedOrAlmostIncludedOrAlmostIncludedByAddingColor(Lenient):
    id: str
    of: List[IncludeOrOf] = []
    uses: Annotated[List[Use], BeforeValidator(_null_as_empty)]
    notes: str | None = None
    prices: Prices | None = None
    status: str | None = None
    spoiler: bool | None = None
    identity: str | None = None
    includes: List[IncludeOrOf] = []
    produces: List[Produce] = []
    requires: Annotated[List[Require], BeforeValidator(_null_as_empty)]
    legalities: Legalities | None = None
    popularity: int | None = None
    description: str | None = None
    manaNeeded: str | None = None
    variantCount: int | None = None
    manaValueNeeded: int | None = None
    notablePrerequisites: str | None = Field(default=None, exclude=True)
    easyPrerequisites: str | None = Field(default=None, exclude=True)

    @computed_field
    @property
    def otherPrerequisites(self) -> str:
        return "\n".join(filter(None, (self.notablePrerequisites, self.easyPrerequisites)))


def _readable_combos(value: Any) -> Any:
    """Leave out combos we can't read rather than failing the whole search."""
    if not isinstance(value, list):
        return value
    combos, errors = [], []
    for item in value:
        try:
            combos.append(IncludedOrAlmostIncludedOrAlmostIncludedByAddingColor.model_validate(item))
        except ValidationError as e:
            errors.append(e)
    if errors:
        logger.error(f"Left out {len(errors)} of {len(value)} unreadable combos, first: {errors[0]}")
    return combos


ComboList = Annotated[
    List[IncludedOrAlmostIncludedOrAlmostIncludedByAddingColor],
    BeforeValidator(_readable_combos),
]


class Results(Lenient):
    identity: str | None = None
    included: ComboList
    includedByChangingCommanders: List[Any] = []
    almostIncluded: ComboList = []
    almostIncludedByAddingColors: ComboList = []
    almostIncludedByChangingCommanders: List[Any] = []
    almostIncludedByAddingColorsAndChangingCommanders: List[Any] = []


class SearchResponse(BaseModel):
    count: int | None
    next: None
    previous: None
    results: Results | None
