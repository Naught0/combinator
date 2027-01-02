import pytest

from app import db, saved_decks
from app.card_list import parse_card_list, set_quantities, unmatched_names
from app.models.api import Deck, DeckMeta, ScryfallCard
from app.models.commanders_spellbook import Results
from app.sources.moxfield.api import MoxfieldNotFoundError
from app.sources.scryfall.api import get_scryfall_cards

URL = "/api/me/decks"
LIST = "1 Sol Ring\n10 Forest\n1 Llanowar Elves"


def card(name: str, type: str = "Artifact") -> dict:
    return {
        "id": name,
        "name": name,
        "oracle_text": "",
        "type": type,
        "image": f"https://cards.scryfall.io/normal/front/{name}.jpg",
    }


@pytest.fixture(autouse=True)
def upstream(monkeypatch):
    """Stand-ins for the deck sites, Scryfall and Commander Spellbook."""
    state = {"names": ["Sol Ring", "Forest"], "title": "Linked", "error": None, "loads": 0}

    def get_deck(source, deck_id):
        from app.deck_hash import card_hash

        state["loads"] += 1
        if state["error"]:
            raise state["error"]
        deck = Deck(
            source=source,
            id=deck_id,
            meta=DeckMeta(
                name=state["title"], author="them", url="https://x.test/d",
                colors=[], format="commander", bracket=3,
            ),
            cards=state["names"],
        )
        deck.cards = [card(n) for n in state["names"]]
        deck.hash = card_hash(state["names"])
        return deck

    monkeypatch.setattr("app.snapshots.get_deck", get_deck)
    monkeypatch.setattr(
        "app.saved_decks.get_scryfall_cards",
        lambda names: [card(n) for n in names if n != "Nonsense"],
    )
    monkeypatch.setattr(
        "app.snapshots.fetch_combos",
        lambda payload: {"included": [{}] * len(payload.main)},
    )
    return state


def paste(client, name="Mine", list=LIST, **extra):
    return client.post(URL, json={"name": name, "list": list, **extra})


def link(client, deck_id="abc", source="moxfield"):
    return client.post(URL, json={"source": source, "deck_id": deck_id})


def names(client, **params):
    return [d["name"] for d in client.get(URL, params=params).json()["data"]]


# parsing
def test_parse_card_list_handles_exports():
    text = """Deck
1 Sol Ring (CMM) 703 *F*
4x Lightning Bolt
12 Forest
1x Birds of Paradise (m12) 165 [Ramp] ^Have,#37d67a^
Forest
// a comment
Erase (Not the Urza's Legacy One)

Sideboard:
SB: 2 Negate

Maybeboard
1 Counterspell

Commander (1)
1 Atraxa, Praetors' Voice"""
    assert parse_card_list(text) == {
        "Atraxa, Praetors' Voice": 1,
        "Sol Ring": 1,
        "Lightning Bolt": 4,
        "Forest": 13,
        "Birds of Paradise": 1,
        "Erase (Not the Urza's Legacy One)": 1,
        "Negate": 2,
    }
    assert next(iter(parse_card_list(text))) == "Atraxa, Praetors' Voice"
    assert parse_card_list("\n  \nDeck\n") == {}


def test_unmatched_names_accepts_either_half():
    assert unmatched_names(["fire", "Fire // Ice", "Bogus"], ["Fire // Ice"]) == ["Bogus"]


def test_cover_art_prefers_the_commander():
    cards = [
        ScryfallCard(**card("Forest", "Basic Land")),
        ScryfallCard(**card("Sol Ring")),
        ScryfallCard(**card("Atraxa", "Legendary Creature")),
    ]
    assert "/art_crop/front/Atraxa" in saved_decks.cover_art(cards, "commander")
    assert "/art_crop/front/Sol Ring" in saved_decks.cover_art(cards, "modern")
    assert "Forest" in saved_decks.cover_art(cards[:1], None)
    assert saved_decks.cover_art([], None) is None


# access
def test_login_required(anon):
    assert anon.get(URL).status_code == 401
    assert paste(anon).status_code == 401
    assert anon.get(f"{URL}/x").status_code == 401
    assert anon.delete(f"{URL}/x").status_code == 401


def test_decks_are_private_to_their_owner(client, client2):
    id = paste(client).json()["id"]
    assert client2.get(f"{URL}/{id}").status_code == 404
    assert client2.put(f"{URL}/{id}", json={"name": "x", "list": LIST}).status_code == 404
    client2.delete(f"{URL}/{id}")
    assert client.get(f"{URL}/{id}").status_code == 200
    assert names(client2) == []


def test_deleting_the_account_deletes_its_decks(client, client2):
    paste(client)
    paste(client2, name="Theirs")
    assert client.delete("/api/auth/me").status_code == 204
    assert db.fetch_all("SELECT name FROM saved_decks") == [("Theirs",)]


# pasted lists
def test_pasted_deck_crud(client):
    res = paste(client, list=LIST + "\n1 Nonsense", format="modern")
    assert res.status_code == 201
    assert res.json()["unmatched"] == ["Nonsense"]
    id = res.json()["id"]

    deck = client.get(f"{URL}/{id}").json()
    assert deck["list"] == LIST + "\n1 Nonsense"
    assert [c["name"] for c in deck["cards"]] == ["Sol Ring", "Forest", "Llanowar Elves"]
    assert (deck["source"], deck["author"], deck["format"]) == ("paste", "u", "modern")

    listed = client.get(URL).json()
    assert listed["totalResults"] == 1
    assert listed["data"][0]["card_count"] == 13
    # worked out in the background task after saving
    assert listed["data"][0]["combo_count"] == 3

    res = client.put(f"{URL}/{id}", json={"name": " Renamed ", "list": "2 Opt"})
    assert res.status_code == 200
    deck = client.get(f"{URL}/{id}").json()
    assert (deck["name"], deck["card_count"], deck["format"]) == ("Renamed", 2, None)
    assert deck["updated_at"] >= deck["created_at"]

    assert client.delete(f"{URL}/{id}").status_code == 204
    assert client.get(f"{URL}/{id}").status_code == 404


def test_pasted_deck_validation(client):
    assert paste(client, name="  ").status_code == 422
    assert paste(client, format="nope").status_code == 422
    assert paste(client, list="\n").status_code == 400
    assert paste(client, list="Nonsense").status_code == 400
    assert paste(client, list="\n".join(f"card {i}x" for i in range(1001))).status_code == 400


def test_card_lookup_failure_saves_nothing(client, monkeypatch):
    def boom(_):
        raise RuntimeError

    monkeypatch.setattr("app.saved_decks.get_scryfall_cards", boom)
    assert paste(client).status_code == 502
    assert names(client) == []


# links
@pytest.mark.parametrize(
    "url,source,deck_id",
    [
        ("https://moxfield.com/decks/AbC-1_/", "moxfield", "AbC-1_"),
        ("https://archidekt.com/decks/123/my_deck", "archidekt", "123"),
        ("https://www.mtggoldfish.com/deck/456", "mtggoldfish", "456"),
    ],
)
def test_save_by_url(client, url, source, deck_id):
    assert client.post(URL, json={"url": url}).status_code == 201
    deck = client.get(URL).json()["data"][0]
    assert (deck["source"], deck["deck_id"], deck["name"]) == (source, deck_id, "Linked")


def test_bad_urls(client):
    for url in ("https://example.com/1", "https://archidekt.com/decks/none", "hello"):
        assert client.post(URL, json={"url": url}).status_code == 400


def test_saving_a_link_twice_keeps_one(client):
    first = link(client).json()["id"]
    assert link(client).json()["id"] == first
    assert len(names(client)) == 1
    lookup = f"{URL}/lookup"
    params = {"source": "moxfield", "deck_id": "abc"}
    assert client.get(lookup, params=params).json() == {"id": first}
    client.delete(f"{URL}/{first}")
    assert client.get(lookup, params=params).json() == {"id": None}


def test_linked_decks_cannot_be_edited_only_synced(client, upstream):
    id = link(client).json()["id"]
    assert client.put(f"{URL}/{id}", json={"name": "x", "list": LIST}).status_code == 409

    assert client.post(f"{URL}/{id}/sync").json()["changed"] is False
    upstream.update(names=["Opt"], title="New title")
    assert client.post(f"{URL}/{id}/sync").json()["changed"] is True
    deck = client.get(URL).json()["data"][0]
    assert (deck["name"], deck["card_count"], deck["combo_count"]) == ("New title", 1, 1)

    pasted = paste(client).json()["id"]
    assert client.post(f"{URL}/{pasted}/sync").status_code == 409


def test_failed_sync_keeps_the_saved_copy(client, upstream):
    id = link(client).json()["id"]
    upstream["error"] = MoxfieldNotFoundError("gone")
    assert client.post(f"{URL}/{id}/sync").status_code == 404
    assert names(client) == ["Linked"]


def test_saving_reuses_a_just_viewed_copy(client, upstream):
    link(client)
    link(client)
    assert upstream["loads"] == 1


# browsing
def test_filter_sort_and_pages(client):
    paste(client, name="b 100%", format="modern")
    paste(client, name="A", list="1 Opt")
    link(client)
    assert names(client) == ["Linked", "A", "b 100%"]
    assert names(client, sortType="name", sortDirection="ascending") == ["A", "b 100%", "Linked"]
    assert names(client, sortType="combos") == ["b 100%", "Linked", "A"]
    # decks without a bracket go last either way
    assert names(client, sortType="bracket", sortDirection="ascending")[0] == "Linked"
    assert names(client, fmt="modern") == ["b 100%"]
    assert names(client, bracket=3) == ["Linked"]
    assert names(client, filter="llanowar") == ["b 100%"]
    assert names(client, filter="0%") == ["b 100%"]
    assert names(client, filter="_") == []

    page = client.get(URL, params={"pageSize": 2, "pageNumber": 9}).json()
    assert (page["pageNumber"], page["totalPages"], len(page["data"])) == (2, 2, 1)


def test_limit_per_user(client, monkeypatch):
    monkeypatch.setattr(saved_decks, "MAX_PER_USER", 1)
    link(client)
    assert paste(client).status_code == 409
    # updating the one already saved still works
    assert link(client).status_code == 201


def test_works_without_the_cache_database(client):
    db.cache.disable()
    paste(client)
    assert client.get(URL).json()["data"][0]["combo_count"] is None


# changing cards in place
def test_set_quantities_keeps_the_rest_of_the_list():
    text = "Commander\n1 Krenko\n\n1x Sol Ring (CMM) 703\n// note\n4 Forest\n2 Forest\n\nSideboard\n1 Negate"
    out = set_quantities(text, {"Forest": 7, "Sol Ring": 2, "Opt": 1, "Negate": 0})
    assert out == (
        "Commander\n1 Krenko\n\n2 Sol Ring (CMM) 703\n// note\n7 Forest\n1 Opt\n\nSideboard"
    )
    assert set_quantities("1 Fire", {"Fire // Ice": 0}) == ""
    assert set_quantities("SB: 1 Opt", {"Opt": 3}) == "SB: 3 Opt"


def test_set_quantities_never_adds_to_the_commanders():
    out = set_quantities("Commander\n1 Krenko", {"Opt": 1})
    assert parse_card_list(out) == {"Krenko": 1, "Opt": 1}
    assert next(iter(parse_card_list(out))) == "Krenko"
    assert set_quantities("", {"Opt": 1}) == "1 Opt"


def test_blank_line_ends_the_commanders():
    assert list(parse_card_list("1 Opt\nCommander\n1 Krenko\n\n1 Sol Ring")) == [
        "Krenko", "Opt", "Sol Ring",
    ]


def test_change_cards_looks_up_only_new_ones(client, monkeypatch):
    id = paste(client, format="modern").json()["id"]
    asked = []

    def look_up(names):
        asked.extend(names)
        return [card(n) for n in names if n != "Nonsense"]

    monkeypatch.setattr("app.saved_decks.get_scryfall_cards", look_up)
    url = f"{URL}/{id}"
    deck = client.patch(url, json={"cards": {"Opt": 1, "Forest": 3, "Sol Ring": 0}}).json()
    assert asked == ["Opt"]
    assert deck["quantities"] == {"Forest": 3, "Llanowar Elves": 1, "Opt": 1}
    assert (deck["name"], deck["format"], deck["card_count"]) == ("Mine", "modern", 5)

    res = client.patch(url, json={"cards": {"Nonsense": 1}})
    assert (res.status_code, res.json()["detail"]) == (400, "No card called Nonsense")
    everything = {n: 0 for n in deck["quantities"]}
    assert client.patch(url, json={"cards": everything}).status_code == 400
    assert client.get(url).json()["quantities"] == deck["quantities"]


def test_change_name_and_format_alone(client):
    url = f"{URL}/{paste(client, format='modern').json()['id']}"
    assert client.patch(url, json={"name": "New"}).json()["format"] == "modern"
    deck = client.patch(url, json={"format": None}).json()
    assert (deck["name"], deck["format"], deck["list"]) == ("New", None, LIST)
    assert client.patch(url, json={"name": " "}).status_code == 422
    assert client.patch(url, json={"cards": {"a\nb": 1}}).status_code == 422
    assert client.patch(url, json={"cards": {"Opt": -1}}).status_code == 422


def test_change_needs_an_owned_pasted_deck(client, client2):
    linked = link(client).json()["id"]
    assert client.patch(f"{URL}/{linked}", json={"cards": {"Opt": 1}}).status_code == 409
    pasted = paste(client).json()["id"]
    assert client2.patch(f"{URL}/{pasted}", json={"name": "x"}).status_code == 404
    assert client2.get(f"{URL}/{pasted}/combos?hash=x").status_code == 404


def test_combos_are_stored_once_and_match_the_shown_cards(client, monkeypatch):
    calls = []

    def fetch(payload):
        calls.append(1)
        return {k: [] for k in Results.model_fields if k != "identity"} | {"identity": "C"}

    monkeypatch.setattr("app.snapshots.fetch_combos", fetch)
    id = paste(client).json()["id"]
    deck = client.patch(f"{URL}/{id}", json={"cards": {"Opt": 1}}).json()
    calls.clear()
    for _ in range(2):
        res = client.get(f"{URL}/{id}/combos", params={"hash": deck["hash"]})
        assert res.status_code == 200
    assert calls == [1]
    assert client.get(f"{URL}/{id}/combos", params={"hash": "old"}).status_code == 409


# two-part cards
def test_scryfall_two_part_cards(monkeypatch):
    asked = []

    class Resp:
        status_code = 200

        def raise_for_status(self):
            pass

        def json(self):
            face = {"oracle_text": "front", "image_uris": {"normal": "front.jpg"}}
            back = {"oracle_text": "back", "image_uris": {"normal": "back.jpg"}}
            return {
                "data": [
                    {"id": "1", "name": "Delver // Aberration", "type_line": "Creature // Creature", "card_faces": [face, back]},
                    {"id": "2", "name": "Fire // Ice", "oracle_text": "x", "image_uris": {"normal": "f.jpg"}},
                ]
            }

    def post(url, json, **_):
        asked.extend(i["name"] for i in json["identifiers"])
        return Resp()

    monkeypatch.setattr("app.sources.scryfall.api.requests.post", post)
    cards = get_scryfall_cards(["Delver // Aberration", "Delver", "Fire // Ice", ""])
    assert asked == ["Delver", "Fire"]
    assert [c["name"] for c in cards] == ["Delver // Aberration", "Fire // Ice"]
    assert (cards[0]["image"], cards[0]["oracle_text"]) == ("front.jpg", "front\n//\nback")
