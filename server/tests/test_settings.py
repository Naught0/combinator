import pytest

from app import db

URL = "/api/me/settings"


def test_empty_until_saved(client):
    assert client.get(URL).json() == {}


def test_changes_merge_and_stay_private(client, client2):
    assert client.patch(URL, json={"layout": "list", "expandAll": True}).status_code == 204
    assert client.patch(URL, json={"expandAll": False, "cardPreviewSize": 200}).status_code == 204
    assert client.get(URL).json() == {
        "layout": "list",
        "expandAll": False,
        "cardPreviewSize": 200,
    }
    assert client2.get(URL).json() == {}


def test_drops_unknown_settings(client):
    assert client.patch(URL, json={"layout": "grid", "nope": 1}).status_code == 204
    assert client.get(URL).json() == {"layout": "grid"}


@pytest.mark.parametrize(
    "bad", [{"previewPosition": "middle"}, {"cardPreviewSize": 5}, {"layout": 1}]
)
def test_rejects_bad_values(client, bad):
    assert client.patch(URL, json=bad).status_code == 422
    assert client.get(URL).json() == {}


def test_needs_login(anon):
    assert anon.get(URL).status_code == 401
    assert anon.patch(URL, json={"layout": "grid"}).status_code == 401


def test_deleting_the_account_removes_settings(client, user):
    client.patch(URL, json={"layout": "list"})
    client.delete("/api/auth/me")
    row = db.fetch_one("SELECT settings_json FROM users WHERE id = ?", (user["id"],))
    assert row == (None,)
