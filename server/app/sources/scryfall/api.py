from collections.abc import Mapping
from typing import Literal

import backoff
import requests

from app.const import ACCEPT, USER_AGENT
from app.logs import logger
from app.util import chunk_array, front_name


@backoff.on_exception(
    backoff.expo,
    requests.RequestException,
    max_tries=3,
    giveup=lambda x: x.status_code != 429 or x.status,
)
def scryfall_request(card_names: list[str]) -> list[dict]:
    """Takes a list of card names and spits out a dict w/ images.
    Respects 429 ratelimiting

    Args:
        card_list_chunk (List[str]):

    Returns:
        Dict[str, str]: _description_
    """
    ret = []
    resp = requests.post(
        "https://api.scryfall.com/cards/collection",
        json={"identifiers": [{"name": n} for n in card_names if n]},
        headers={"User-Agent": USER_AGENT, "Accept": ACCEPT},
    )

    try:
        resp.raise_for_status()
    except requests.HTTPError:
        logger.error(
            f"Scryfall request failed with status {resp.status_code}:\n{resp.json()}"
        )
        raise

    data = resp.json()["data"]
    for card in data:
        # Two-sided cards keep their images and rules text on each face
        faces = card.get("card_faces") or [{}]
        images = card.get("image_uris") or faces[0].get("image_uris")
        if not images:
            logger.warning(f"Missing image_uris for card: {card['name']}")
            continue
        text = card.get("oracle_text")
        if text is None:
            text = "\n//\n".join(f.get("oracle_text", "") for f in faces)

        ret.append(
            {
                "name": card["name"],
                "image": images["normal"],
                "id": card["id"],
                "oracle_text": text,
                "type": card.get("type_line", ""),
                "game_changer": bool(card.get("game_changer", False)),
            }
        )

    return ret


def get_scryfall_cards(
    card_names: list[str],
) -> list[
    Mapping[
        Literal["id", "oracle_text", "name", "type", "image", "game_changer"],
        str | bool,
    ]
]:
    # Scryfall only finds two-part cards ("Fire // Ice") by their first half; the
    # full name it answers with is the one Commander Spellbook uses.
    fronts = list(dict.fromkeys(f for n in card_names if (f := front_name(n))))
    cards = {}
    # Respect scryfall API
    for chunk in chunk_array(fronts, 75):
        for card in scryfall_request(chunk):
            cards.setdefault(card["name"], card)

    return list(cards.values())
