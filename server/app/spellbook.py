import requests

from app.const import USER_AGENT
from app.models.api import ComboSearchPayload


def fetch_combos(data: ComboSearchPayload):
    resp = requests.get(
        "https://backend.commanderspellbook.com/find-my-combos",
        json=data.model_dump(mode="json"),
        headers={"User-Agent": USER_AGENT},
        timeout=30,
    )
    resp.raise_for_status()
    results = resp.json().get("results")
    if not isinstance(results, dict) or not isinstance(results.get("included"), list):
        raise ValueError("Unexpected Commander Spellbook response")
    return results
