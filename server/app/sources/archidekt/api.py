from pyrchidekt.api import getDeckById

from app.const import COLOR_MAP
from app.models.api import Deck
from app.util import normalize_format


def get_archidekt_deck(deck_id: str) -> Deck:
    data = getDeckById(deck_id)
    author = data.owner.username
    title = data.name
    # commanders first: a saved deck's tile shows the first legend's art
    ordered = sorted(data.cards, key=lambda x: "Commander" not in (x.categories or []))
    cards = dict.fromkeys(x.card.oracle_card.name for x in ordered)
    commanders = dict.fromkeys(
        x.card.oracle_card.name for x in ordered if "Commander" in (x.categories or [])
    )
    colors = []
    for card in data.cards:
        colors.extend(card.card.oracle_card.color_identity)

    return Deck(
        id=deck_id,
        source="archidekt",
        meta={
            "name": title,
            "author": author,
            "url": f"https://archidekt.com/decks/{deck_id}",
            "colors": list(set(COLOR_MAP[x.lower()] for x in colors)),
            "format": normalize_format(str(data.format) if data.format else None),
            "commanders": list(commanders) or None,
        },
        cards=list(cards),
    )
