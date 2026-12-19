from app import catalog, db, indexing
from app.models.moxfield import MoxfieldDeck

PCT = {"white": 0, "blue": 0, "black": 0, "red": 0, "green": 0}
USER = {"userName": "bob", "displayName": "bob", "badges": []}


def deck(i, fmt="commander"):
    return MoxfieldDeck.model_validate(
        {
            "id": f"id{i}", "name": f"d{i}", "hasPrimer": False, "format": fmt,
            "areCommentsEnabled": False, "visibility": "public", "publicUrl": f"https://moxfield.com/decks/d{i}",
            "publicId": f"d{i}", "likeCount": 0, "viewCount": 0, "commentCount": 0, "isLegal": True,
            "authorsCanEdit": False, "isShared": False, "mainCardIdIsCardFace": False,
            "mainCardIdIsBackFace": False, "createdByUser": USER, "authors": [USER],
            "createdAtUtc": "2026-01-01T00:00:00Z", "lastUpdatedAtUtc": "2026-01-01T00:00:00Z",
            "mainboardCount": 100, "sideboardCount": 0, "maybeboardCount": 0, "hubNames": [],
            "colors": [], "colorPercentages": PCT, "colorIdentity": [], "colorIdentityPercentages": PCT,
        }
    )


def stored_ids():
    return sorted(r[0] for r in db.cache.fetch_all("SELECT deck_id FROM user_decks WHERE owner='bob'"))


def test_commander_catalog_only_answers_commander_queries():
    catalog.mark_complete("bob", "commander")
    assert catalog.has_catalog("bob", "commander")
    assert not catalog.has_catalog("bob", None)
    assert not catalog.has_catalog("bob", "modern")

    catalog.mark_complete("bob", "all")
    assert catalog.has_catalog("bob", None)
    catalog.mark_complete("bob", "commander")  # never narrows a full list
    assert catalog.has_catalog("bob", None)


def test_commander_scan_lists_commander_only_and_keeps_other_decks(monkeypatch, user):
    for d in (deck(1), deck(2), deck(3, "modern")):
        catalog.upsert("bob", d)
    asked = []

    def listing(name, fmt=None):
        asked.append(fmt)
        return [deck(1)], True  # d2 was deleted on Moxfield

    monkeypatch.setattr(indexing, "_list_decks", listing)
    monkeypatch.setattr(indexing, "_is_cached", lambda *a: True)
    token = indexing.try_start("bob", user["id"], "commander")
    indexing._run("bob", token)

    assert asked == ["commander"]
    assert stored_ids() == ["d1", "d3"]  # the modern deck is untouched
    assert indexing.get_job("bob")["scope"] == "commander"
    assert catalog.has_catalog("bob", "commander") and not catalog.has_catalog("bob")


def test_scan_scope_is_validated_and_stored(client, monkeypatch):
    from app.routes import indexing as routes_indexing

    monkeypatch.setattr(routes_indexing, "moxfield_user_exists", lambda name: True)
    monkeypatch.setattr(indexing, "start_in_background", lambda name, token: None)
    assert client.post("/api/user/moxfield/alice/index?scope=everything").status_code == 422
    r = client.post("/api/user/moxfield/alice/index?scope=commander")
    assert r.status_code == 202 and r.json()["scope"] == "commander"
