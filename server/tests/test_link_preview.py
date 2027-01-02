import pytest

from app import db, deck_cache
from app.models.api import DeckResponse

URL = "/api/deck/moxfield/d1/link-preview"


def card(name: str, type: str) -> dict:
    image = f"https://cards.scryfall.io/normal/front/a/b/{name}.jpg"
    return dict(id=name, name=name, oracle_text="", type=type, image=image)


CARDS = [
    card("Helper", "Legendary Creature — Elf"),
    card("Boss", "Legendary Creature — God"),
    card("Forest", "Basic Land — Forest"),
]


def store(cards=CARDS, **meta):
    meta = dict(name="Big Deck", author="ann", url="u", colors=[], **meta)
    deck_cache.store(
        DeckResponse(source="moxfield", id="d1", hash="h1", meta=meta, cards=cards)
    )


def count_combos(n: int):
    db.cache.execute(
        "INSERT INTO deck_snapshots (hash, cards_json, combos_json, combo_count, "
        "game_changer_count) VALUES ('h1', 'x', 'x', ?, 0)",
        (n,),
    )


def test_unknown_deck_is_not_fetched(anon, monkeypatch):
    def fetch(*_):
        raise AssertionError("asked the deck site")

    monkeypatch.setattr("app.snapshots.get_deck", fetch)
    monkeypatch.setattr("app.routes.api.get_deck", fetch)
    assert anon.get(URL).status_code == 404
    assert anon.get("/api/deck/nowhere/d1/link-preview").status_code == 422


def test_stored_deck(anon):
    store(format="commander", bracket=3, commanders=["Boss"])
    count_combos(12)
    assert anon.get(URL).json() == {
        "title": "Big Deck by ann",
        "description": "Commander · Bracket 3 · 12 combos",
        "image": "https://cards.scryfall.io/art_crop/front/a/b/Boss.jpg",
    }


@pytest.mark.parametrize("n, text", [(0, "No combos"), (1, "1 combo"), (2, "2 combos")])
def test_combo_count(anon, n, text):
    store()
    count_combos(n)
    assert anon.get(URL).json()["description"] == text


def test_leaves_out_what_is_not_known(anon):
    store(cards=[], format="pauper_commander")
    preview = anon.get(URL).json()
    assert preview["description"] == "Pauper Commander"
    assert preview["image"] is None
    store(cards=[])
    assert anon.get(URL).json()["description"] is None


def test_crawlers_do_not_keep_a_deck_stored(anon):
    store()
    db.cache.execute("UPDATE deck_cache SET last_used_at = '2000-01-01 00:00:00'")
    anon.get(URL)
    assert db.cache.fetch_one("SELECT last_used_at FROM deck_cache")[0].startswith("2000")
