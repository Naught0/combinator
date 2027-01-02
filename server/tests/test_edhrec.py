import json
import time
from types import SimpleNamespace

import pytest
import requests

from app import const, db, edhrec
from app.sources.edhrec import client as ec
from app.sources.edhrec import parse


def view(name, decks=50, potential=100, **extra):
    return {
        "id": f"id-{name}",
        "name": name,
        "num_decks": decks,
        "potential_decks": potential,
        "synergy": 0.2,
        "lift": 2.0,
        **extra,
    }


def commander_page(name="Test Dragon", slug="test-dragon"):
    return {
        "creature": 30,
        "land": 36,
        "panels": {
            "articles": [
                {
                    "date": "Dec 4, 2026",
                    "href": "https://edhrec.com/articles/dragon",
                    "value": "Dragons &amp; You",
                    "author": {"name": "Ann"},
                    "excerpt": "About dragons.",
                    "media": "https://cloudflare.edhrec.com/a.png",
                },
                {"date": "Dec 4, 2026", "href": "javascript:alert(1)", "value": "Bad"},
            ],
        },
        "container": {
            "json_dict": {
                "card": {
                    "id": "cid",
                    "name": name,
                    "names": [name],
                    "slug": slug,
                    "url": f"/commanders/{slug}",
                    "rank": 3,
                    "num_decks": 100,
                    "salt": 1.5,
                },
                "cardlists": [
                    {"tag": "topcards", "header": "Top Cards", "cardviews": [view("Sol Ring", 90)]},
                    {
                        "tag": "manaartifacts",
                        "header": "Mana Artifacts",
                        "cardviews": [view("Sol Ring", 90), view("Mox")],
                    },
                    {"tag": "lands", "header": "Lands", "cardviews": [view("Forest", 99)]},
                ],
            }
        },
    }


SALT_1 = {
    "container": {
        "json_dict": {
            "cardlists": [
                {
                    "cardviews": [{"name": "Stasis", "salt": "3.05"}],
                    "more": "top/salt--1.json",
                }
            ]
        }
    }
}
SALT_2 = {"cardviews": [{"name": "Mox", "salt": 1.2}]}


def item(url, title, names, date="Tue, 22 Dec 2026 11:30:43 +0000"):
    links = "".join(f'<a class="edhrecp__link-a" content="{n}" href="#">{n}</a>' for n in names)
    return f"""<item><title>{title}</title><link>{url}</link>
      <dc:creator><![CDATA[Ben]]></dc:creator><pubDate>{date}</pubDate>
      <description><![CDATA[<img src="https://cloudflare.edhrec.com/x.png"/><p>Intro</p>]]></description>
      <content:encoded><![CDATA[{links}
        <div class="edhrecp__card-container" name="Boxed Card"></div>]]></content:encoded></item>"""


FEED = f"""<?xml version="1.0"?><rss version="2.0"
  xmlns:content="http://purl.org/rss/1.0/modules/content/"
  xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
  {item("https://edhrec.com/articles/common", "Common &#124; Card", ["Sol Ring"])}
  {item("https://edhrec.com/articles/rare", "Rare Card", ["Sol Ring", "Odd Relic", "Forest"])}
  {item("https://elsewhere.example/x", "Not theirs", ["Sol Ring"])}
</channel></rss>""".encode()


def reply(body=b"", status=200, headers=None):
    if not isinstance(body, bytes):
        body = json.dumps(body).encode()
    return SimpleNamespace(status_code=status, content=body, headers=headers or {})


NO_PAGE = reply(b"<Error><Code>AccessDenied</Code></Error>", 403)


class FakeEdhrec:
    """Answers by the end of the URL; anything unlisted doesn't exist."""

    def __init__(self):
        self.pages = {
            "commanders/test-dragon.json": reply(commander_page(), headers={"ETag": "v1"}),
            "top/salt.json": reply(SALT_1),
            "top/salt--1.json": reply(SALT_2),
            "articles/feed": reply(FEED),
        }
        self.requests = []

    def get(self, url, headers, timeout):
        self.requests.append((url, headers))
        for end, answer in self.pages.items():
            if url.endswith(end):
                if isinstance(answer, Exception):
                    raise answer
                return answer
        return NO_PAGE

    def count(self, end):
        return sum(url.endswith(end) for url, _ in self.requests)


@pytest.fixture
def site(monkeypatch):
    fake = FakeEdhrec()
    monkeypatch.setattr(ec.requests, "get", fake.get)
    monkeypatch.setattr(edhrec, "_spawn", lambda work: work())
    return fake


def ask(c, cards=("Sol Ring", "Odd Relic"), commanders=("Test Dragon",), focus=()):
    body = {"cards": list(cards), "commanders": list(commanders), "focus": list(focus)}
    r = c.post("/api/edhrec/deck", json=body)
    assert r.status_code == 200, r.text
    return r.json()


def age(key, seconds):
    db.cache.execute(
        "UPDATE edhrec_pages SET fetched_at = ? WHERE key = ?", (int(time.time() - seconds), key)
    )


@pytest.mark.parametrize(
    "name, expected",
    [
        ("Miirym, Sentinel Wyrm", "miirym-sentinel-wyrm"),
        ("Urza's Incubator", "urzas-incubator"),
        ("Hit It!", "hit-it"),
        ("Lim-Dûl's Vault", "lim-duls-vault"),
        ("Esika, God of the Tree // The Prismatic Bridge", "esika-god-of-the-tree"),
        ("../../etc", "etc"),
    ],
)
def test_slug(name, expected):
    assert parse.slug(name) == expected


def test_deck_answer(anon, site):
    body = ask(anon, ["Sol Ring", "Odd Relic", "Stasis", "Forest"])
    assert body["commander_status"] == "found"
    assert body["commander"]["rank"] == 3
    assert body["commander"]["types"] == {"creature": 30, "land": 36}
    # listed once each, without basics
    assert [(c["name"], c["share"]) for c in body["played"]] == [("Sol Ring", 0.9), ("Mox", 0.5)]
    assert body["salt"] == {
        "cards": [{"name": "Stasis", "salt": 3.05}],
        "scores": {"stasis": 3.05, "mox": 1.2},
    }
    assert body["pending"] == []


def test_only_relevant_articles(anon, site):
    # the feed's articles only mention Sol Ring, which says nothing about the deck
    (article,) = ask(anon)["articles"]
    # the unsafe link on the same page is dropped
    assert (article["title"], article["about"]) == ("Dragons & You", "Test Dragon")


def card_page(*titles):
    article = commander_page()["panels"]["articles"][0]
    return {
        "panels": {
            "articles": [
                {**article, "value": t, "href": f"https://edhrec.com/articles/{i}"}
                for i, t in enumerate(titles)
            ]
        }
    }


def test_articles_about_focus_cards(anon, site):
    site.pages["cards/odd-relic.json"] = reply(card_page("Some List", "Odd Relic Deep Dive"))
    articles = ask(anon, focus=["Odd Relic"])["articles"]
    assert [(a["title"], a["about"]) for a in articles] == [
        ("Odd Relic Deep Dive", "Odd Relic"),
        ("Dragons & You", "Test Dragon"),
        ("Some List", "Odd Relic"),
        ("Rare Card", "Odd Relic"),
    ]
    ask(anon, focus=["Odd Relic"])
    assert site.count("odd-relic.json") == 1


def test_at_most_four_articles(anon, site):
    site.pages["cards/odd-relic.json"] = reply(card_page(*"ABCDEFG"))
    assert len(ask(anon, focus=["Odd Relic"])["articles"]) == 4


def test_new_article_naming_a_card_in_its_title(anon, site):
    xml = FEED.replace(b"<title>Rare Card", b"<title>Why Odd Relic Works")
    site.pages["articles/feed"] = reply(xml)
    assert ask(anon)["articles"][0]["about"] == "Odd Relic"


def test_focus_must_be_in_the_deck(anon, site):
    ask(anon, focus=["Elsewhere", "Test Dragon"])
    assert not any("/cards/" in url for url, _ in site.requests)


def test_excerpt_skips_the_picture_credit():
    opening = "Welcome to a long enough first paragraph of the article."
    xml = FEED.replace(b"<p>Intro</p>", b"<p>| Art by Ann Lee Welcome to</p>").replace(
        b'<div class="edhrecp__card-container"',
        f"<p>Card | Art by Ann Lee, who paints a lot of things</p><p>{opening}</p>"
        '<div class="edhrecp__card-container"'.encode(),
    )
    assert parse.feed(xml)[0]["excerpt"] == opening


def test_second_visit_sends_nothing(anon, client, site):
    ask(anon)
    sent = len(site.requests)
    assert sent == 4  # commander, two salt pages, feed
    ask(client, ["Mox"])
    assert len(site.requests) == sent


def test_old_page_served_and_checked_with_etag(anon, site):
    ask(anon)
    age("commander:test-dragon", edhrec.COMMANDER_MAX_AGE + 1)
    site.pages["commanders/test-dragon.json"] = reply(status=304)
    assert ask(anon)["commander"]["name"] == "Test Dragon"
    url, headers = site.requests[-1]
    assert url.endswith("test-dragon.json") and headers["If-None-Match"] == "v1"
    ask(anon)
    assert site.count("test-dragon.json") == 2


def test_missing_commander_is_remembered(anon, site):
    assert ask(anon, commanders=["Nobody"])["commander_status"] == "missing"
    assert ask(anon, commanders=["Nobody"])["commander_status"] == "missing"
    assert site.count("nobody.json") == 1


def test_partners_found_in_either_order(anon, site):
    site.pages["commanders/zed-abe.json"] = reply(commander_page("Zed", "zed-abe"))
    assert ask(anon, commanders=["Abe", "Zed"])["commander_status"] == "found"


def test_redirect_followed_once(anon, site):
    site.pages["commanders/old-name.json"] = reply({"redirect": "/commanders/test-dragon"})
    assert ask(anon, commanders=["Old Name"])["commander"]["name"] == "Test Dragon"


@pytest.mark.parametrize(
    "answer",
    [reply(b"slow down", 429), reply(b"blocked", 403), reply(b"", 503), requests.Timeout()],
)
def test_refusal_stops_every_request(anon, site, answer):
    site.pages["commanders/test-dragon.json"] = answer
    body = ask(anon)
    assert body["commander_status"] == "unavailable" and body["pending"] == []
    ask(anon, commanders=["Someone Else"])
    assert len(site.requests) == 1


def test_changed_format_is_not_retried_on_every_view(anon, site):
    site.pages["commanders/test-dragon.json"] = reply({"new": "shape"})
    for _ in range(3):
        assert ask(anon)["commander_status"] == "unavailable"
    assert site.count("test-dragon.json") == 1


def test_failed_refresh_keeps_the_old_copy(anon, site):
    ask(anon)
    age("commander:test-dragon", edhrec.COMMANDER_MAX_AGE + 1)
    site.pages["commanders/test-dragon.json"] = reply(b"", 500)
    for _ in range(2):
        assert ask(anon)["commander_status"] == "found"
    assert site.count("test-dragon.json") == 2


def test_daily_limit(anon, site, monkeypatch):
    monkeypatch.setattr(ec, "MAX_REQUESTS_PER_DAY", 2)
    ask(anon)
    ask(anon, commanders=["Someone Else"])
    assert len(site.requests) == 2


def test_requests_are_spaced(site, monkeypatch):
    slept = []
    monkeypatch.setattr(ec, "SECONDS_BETWEEN_REQUESTS", 3)
    monkeypatch.setattr(ec.time, "sleep", slept.append)
    ec.get(ec.FEED_URL)
    ec.get(ec.FEED_URL)
    assert 2.5 < slept[-1] <= 3


def test_first_load_reports_what_is_pending(anon, site, monkeypatch):
    monkeypatch.setattr(edhrec, "_spawn", lambda work: None)
    assert ask(anon)["pending"] == ["salt", "articles"]


def test_turned_off(anon, site, monkeypatch):
    monkeypatch.setattr(const, "EDHREC_ENABLED", False)
    assert anon.get("/api/edhrec/status").json() == {"enabled": False}
    assert anon.post("/api/edhrec/deck", json={"cards": ["A"]}).status_code == 404
    with pytest.raises(ec.EdhrecUnavailable):
        ec.get(ec.FEED_URL)
    assert site.requests == []


def test_rejects_too_many_commanders(anon):
    r = anon.post("/api/edhrec/deck", json={"cards": ["A"], "commanders": ["A", "B", "C"]})
    assert r.status_code == 422
