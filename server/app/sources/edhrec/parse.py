"""Turns EDHREC's responses into our own shapes. No requests and no storage here."""

import html
import re
import unicodedata
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Optional

from bs4 import BeautifulSoup

from app.util import front_name

SITE = "https://edhrec.com"
TYPES = (
    "creature",
    "instant",
    "sorcery",
    "artifact",
    "enchantment",
    "planeswalker",
    "battle",
    "land",
)
# Lists that rank cards; the others group them by type
RANKED_LISTS = {"newcards": "new", "topcards": "top", "highliftcards": "lift"}
MAX_THEMES = 8
EXCERPT_LENGTH = 240
NS = {
    "content": "http://purl.org/rss/1.0/modules/content/",
    "dc": "http://purl.org/dc/elements/1.1/",
}


def slug(name: str) -> str:
    """A card's name the way EDHREC writes it in URLs."""
    plain = unicodedata.normalize("NFKD", front_name(name)).encode("ascii", "ignore").decode()
    words = re.sub(r"[^a-z0-9\s-]", "", plain.lower())
    return re.sub(r"[\s-]+", "-", words).strip("-")


def _site_url(url: Optional[str]) -> Optional[str]:
    """Links are shown to visitors, so only ones to EDHREC itself are kept."""
    if not url:
        return None
    url = SITE + url if url.startswith("/") and not url.startswith("//") else url
    return url if url.startswith(SITE + "/") else None


def _image(url: Optional[str]) -> Optional[str]:
    return url if url and re.match(r"https://[a-z0-9.-]*\bedhrec\.com/", url) else None


def _shorten(text: str) -> str:
    text = " ".join(html.unescape(text).split())
    if len(text) <= EXCERPT_LENGTH:
        return text
    return text[:EXCERPT_LENGTH].rsplit(" ", 1)[0].rstrip(".,;:") + "…"


def _cards(cardlists: list[dict]) -> list[dict]:
    """Every card on the page once, with the ranked lists it appears in."""
    cards: dict[str, dict] = {}
    for group in cardlists:
        tag = group.get("tag") or ""
        for view in group.get("cardviews") or []:
            name, potential = view.get("name"), view.get("potential_decks") or 0
            if not name:
                continue
            card = cards.setdefault(
                name,
                {
                    "id": view.get("id"),
                    "name": name,
                    "type": None,
                    "lists": [],
                    "decks": view.get("num_decks") or 0,
                    "share": (view.get("num_decks") or 0) / potential if potential else None,
                    "synergy": view.get("synergy"),
                    "lift": view.get("lift"),
                },
            )
            if tag in RANKED_LISTS:
                card["lists"].append(RANKED_LISTS[tag])
            elif not card["type"]:
                card["type"] = group.get("header")
    return list(cards.values())


def _intro(about: BeautifulSoup, body: BeautifulSoup) -> str:
    """The article's summary, or its first real paragraph when the summary was made
    from the text and so starts with the picture's credit."""
    first = about.find("p")
    summary = first.get_text() if first else ""
    if summary and not re.match(r"[^|]{0,80}\| Art by\b", summary.strip()):
        return summary
    paragraphs = (p.get_text() for p in body.find_all("p"))
    return next((p for p in paragraphs if len(p) > 40 and "Art by" not in p), "")


def _panel_article(raw: dict) -> Optional[dict]:
    url = _site_url(raw.get("href"))
    try:
        published = datetime.strptime(raw.get("date") or "", "%b %d, %Y")
    except ValueError:
        return None
    if not url or not raw.get("value"):
        return None
    return {
        "url": url,
        "title": html.unescape(raw["value"]),
        "author": (raw.get("author") or {}).get("name"),
        "excerpt": _shorten(raw.get("excerpt") or ""),
        "image": _image(raw.get("media")),
        "published_at": published.strftime("%Y-%m-%d"),
    }


def redirect(data: dict) -> Optional[str]:
    """The slug a commander page points to, for partners listed the other way around."""
    match = re.fullmatch(r"/commanders/([a-z0-9-]+)", str(data.get("redirect") or ""))
    return match[1] if match else None


def commander(data: dict) -> dict:
    content = data["container"]["json_dict"]
    card = content["card"]
    panels = data.get("panels") or {}
    url = _site_url(card.get("url")) or f"{SITE}/commanders/{card['slug']}"
    return {
        "name": " + ".join(card.get("names") or [card["name"]]),
        "id": card.get("id"),
        "url": url,
        "rank": card.get("rank"),
        "decks": card.get("num_decks") or 0,
        "salt": card.get("salt"),
        "themes": [
            {"name": t["value"], "url": f"{url}/{t['slug']}", "decks": t.get("count") or 0}
            for t in (panels.get("taglinks") or [])[:MAX_THEMES]
            if t.get("value") and re.fullmatch(r"[a-z0-9-]+", t.get("slug") or "")
        ],
        "types": {t: data[t] for t in TYPES if isinstance(data.get(t), int)},
        "cards": _cards(content["cardlists"]),
        "articles": [a for r in panels.get("articles") or [] if (a := _panel_article(r))],
    }


def salt_page(data: dict) -> tuple[list[tuple[str, float]], Optional[str]]:
    """(name, salt) pairs, saltiest first, and the path of the next page."""
    if "container" in data:
        data = data["container"]["json_dict"]["cardlists"][0]
    cards = [(v["name"], float(v["salt"])) for v in data["cardviews"] if v.get("salt")]
    more = re.fullmatch(r"(top/salt[a-z0-9-]*)\.json", data.get("more") or "")
    return cards, more[1] if more else None


def feed(xml: bytes) -> list[dict]:
    """The feed's articles, each with the names of the `cards` it mentions."""
    articles = []
    for item in ET.fromstring(xml).iter("item"):
        url = _site_url(item.findtext("link"))
        title, date = item.findtext("title"), item.findtext("pubDate")
        if not (url and title and date):
            continue
        body = BeautifulSoup(item.findtext("content:encoded", "", NS), "lxml")
        about = BeautifulSoup(item.findtext("description") or "", "lxml")
        picture = about.find("img")
        names = [a["content"] for a in body.select("a.edhrecp__link-a[content]")]
        names += [d["name"] for d in body.select("div.edhrecp__card-container[name]")]
        articles.append(
            {
                "url": url,
                "title": html.unescape(title),
                "author": item.findtext("dc:creator", None, NS),
                "excerpt": _shorten(_intro(about, body)),
                "image": _image(picture.get("src") if picture else None),
                "published_at": parsedate_to_datetime(date)
                .astimezone(timezone.utc)
                .strftime("%Y-%m-%d"),
                "cards": list(dict.fromkeys(n.strip() for n in names if n.strip())),
            }
        )
    return articles
