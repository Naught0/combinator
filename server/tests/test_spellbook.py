import copy
import json
import pathlib

import pytest

from app.routes import api

RAW = json.loads((pathlib.Path(__file__).parent / "spellbook_results.json").read_text())


@pytest.fixture
def search(anon, monkeypatch):
    raw = copy.deepcopy(RAW)
    monkeypatch.setattr(api, "fetch_combos", lambda _: raw)

    def run():
        r = anon.post("/api/combo", json={"commanders": [], "main": []})
        assert r.status_code == 200
        return r.json()

    return raw, run


def test_null_prerequisites(search):
    raw, run = search
    combo = raw["almostIncludedByAddingColors"][0]
    combo["notablePrerequisites"] = combo["easyPrerequisites"] = None
    assert run()["almostIncludedByAddingColors"][0]["otherPrerequisites"] == ""
    combo["easyPrerequisites"] = "Easy."
    assert run()["almostIncludedByAddingColors"][0]["otherPrerequisites"] == "Easy."


@pytest.mark.parametrize("key", [k for k in RAW["included"][0] if k not in ("id", "uses", "requires")])
@pytest.mark.parametrize("change", ["missing", None, {"unexpected": 1}])
def test_combo_survives_changes_to_details(search, key, change):
    raw, run = search
    if change == "missing":
        del raw["included"][0][key]
    else:
        raw["included"][0][key] = change
    combo = run()["included"][0]
    assert combo["id"] == RAW["included"][0]["id"]
    for name in ("of", "includes", "produces"):
        assert isinstance(combo[name], list)


@pytest.mark.parametrize("key", [k for k in RAW if k != "included"])
def test_other_lists_can_vanish(search, key):
    raw, run = search
    del raw[key]
    assert len(run()["included"]) == 1


def test_unreadable_combo_is_left_out(search):
    # a card we can't read must not look like one the deck already has
    raw, run = search
    bad = copy.deepcopy(raw["included"][0])
    bad["uses"][0]["card"] = {"renamed": "x"}
    raw["included"].append(bad)
    assert [c["id"] for c in run()["included"]] == [RAW["included"][0]["id"]]


def test_null_uses_and_requires_are_empty(search):
    raw, run = search
    raw["included"][0]["uses"] = raw["included"][0]["requires"] = None
    combo = run()["included"][0]
    assert combo["uses"] == combo["requires"] == []
