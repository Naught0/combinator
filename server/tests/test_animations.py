"""What the combo animations in frontend/src/ComboAnimation need from the server."""

import json
from pathlib import Path

import pytest

from app.sources.scryfall import api as scryfall

ANIMATED_COMBO = "742-1295"


@pytest.fixture
def results():
    path = Path(__file__).parent / "spellbook_results.json"
    return json.loads(path.read_text())


@pytest.fixture
def search(anon, results, monkeypatch):
    """Search for combos with `results` as Commander Spellbook's answer."""
    monkeypatch.setattr("app.routes.api.fetch_combos", lambda data: results)
    return lambda: anon.post("/api/combo", json={"main": [], "commanders": []})


def animated(combos):
    return next(c for c in combos if c["id"] == ANIMATED_COMBO)


def test_combo_has_the_fields_the_animation_reads(search, results):
    source = animated(results["included"])
    combo = animated(search().json()["included"])
    # The words shown while it plays
    assert combo["description"] == source["description"]
    assert combo["manaNeeded"] == source["manaNeeded"]
    assert [p["feature"]["name"] for p in combo["produces"]] == [
        p["feature"]["name"] for p in source["produces"]
    ]
    # Card ids are what an animation's moves refer to
    uses = [
        (u["card"]["id"], u["card"]["name"], u["zoneLocations"]) for u in combo["uses"]
    ]
    assert uses == [
        (742, "Demonic Consultation", ["H"]),
        (1295, "Thassa's Oracle", ["H"]),
    ]


def test_wording_the_animation_is_matched_by_is_unchanged(search, results):
    """An animation hides when the wording it was made for changes, so a new
    way of joining the prerequisites would hide every one of them."""
    source = animated(results["included"])
    source["notablePrerequisites"] = "You control a Zombie."
    source["easyPrerequisites"] = "It is your turn."
    combo = animated(search().json()["included"])
    assert combo["otherPrerequisites"] == "You control a Zombie.\nIt is your turn."


@pytest.mark.parametrize(
    "notable, easy, expected",
    [
        (None, None, "\n"),
        ("You control a Zombie.", None, "You control a Zombie.\n"),
        (None, "It is your turn.", "\nIt is your turn."),
    ],
)
def test_empty_prerequisites(search, results, notable, easy, expected):
    source = animated(results["included"])
    source["notablePrerequisites"], source["easyPrerequisites"] = notable, easy
    combo = animated(search().json()["included"])
    assert combo["otherPrerequisites"] == expected


@pytest.mark.parametrize("group", ["almostIncluded", "almostIncludedByAddingColors"])
def test_near_miss_without_prerequisites_does_not_hide_the_rest(search, results, group):
    near_miss = {
        **animated(results["included"]),
        "id": "3000-4871-8531",
        "notablePrerequisites": None,
        "easyPrerequisites": None,
    }
    results[group] = [near_miss]
    response = search()
    assert response.status_code == 200
    assert animated(response.json()["included"])
    assert response.json()[group][0]["id"] == "3000-4871-8531"


class ScryfallResponse:
    def __init__(self, cards):
        self.cards = cards

    def raise_for_status(self):
        pass

    def json(self):
        return {"data": self.cards}


def test_card_search_returns_what_the_board_draws(anon, monkeypatch):
    asked = []

    def post(url, json, **kwargs):
        asked.extend(i["name"] for i in json["identifiers"])
        card = {"image_uris": {"normal": "https://img/1"}, "type_line": "Creature"}
        return ScryfallResponse(
            [
                {**card, "id": "1", "name": "Sanguine Bond", "oracle_text": "Whenever"},
                {**card, "id": "2", "name": "No Text"},
                {"id": "3", "name": "No Image", "type_line": "Creature"},
            ]
        )

    monkeypatch.setattr(scryfall.requests, "post", post)
    names = ["Sanguine Bond", "No Text", "No Image"]
    r = anon.post("/api/card/search", json={"cards": names})
    assert r.status_code == 200
    assert asked == names
    drawn = ["name", "image", "oracle_text", "type"]
    # The board finds a missing image by the card's name instead
    assert [[card[field] for field in drawn] for card in r.json()["cards"]] == [
        ["Sanguine Bond", "https://img/1", "Whenever", "Creature"],
        ["No Text", "https://img/1", "", "Creature"],
    ]
