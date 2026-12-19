import requests

from app.const import USER_AGENT
from app.models.api import ComboSearchPayload


def fetch_combos(data: ComboSearchPayload):
    return requests.get(
        "https://backend.commanderspellbook.com/find-my-combos",
        json=data.model_dump(mode="json"),
        headers={"User-Agent": USER_AGENT},
    ).json()["results"]
