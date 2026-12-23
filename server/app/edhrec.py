"""EDHREC data for a deck: stored for everyone, and refreshed only when it's viewed."""

import json
import math
import threading
import time
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import date
from typing import Any, Optional

from app import db
from app.card_list import card_key
from app.logs import logger
from app.sources.edhrec import client, parse
from app.sources.edhrec.client import EdhrecUnavailable

DAY = 24 * 60 * 60
COMMANDER_MAX_AGE = 7 * DAY
SALT_MAX_AGE = 30 * DAY
FEED_MAX_AGE = DAY // 2
# How long to leave something alone after it failed
RETRY_AFTER = 60 * 60

SALT_PAGES = 5
KEEP_ARTICLES_DAYS = 365
MAX_ARTICLES = 9
MAX_COMMANDER_ARTICLES = 3
MAX_MENTIONS = 4
# How fast an article fades: half its weight every this many days
ARTICLE_HALF_LIFE = 60

BASICS = {
    f"{snow}{land}"
    for snow in ("", "snow-covered ")
    for land in ("plains", "island", "swamp", "mountain", "forest", "wastes")
}


@dataclass
class Page:
    data: Optional[dict]
    etag: Optional[str]
    modified: Optional[str]
    fetched_at: int

    def older_than(self, seconds: int) -> bool:
        return time.time() - self.fetched_at > seconds


def _load(key: str) -> Optional[Page]:
    row = db.cache.fetch_one(
        "SELECT data_json, etag, modified, fetched_at FROM edhrec_pages WHERE key = ?", (key,)
    )
    return Page(db.unpack_json(row[0]) if row[0] else None, *row[1:]) if row else None


def _store(key: str, data: Optional[dict], reply: client.Reply) -> None:
    db.cache.execute(
        "INSERT OR REPLACE INTO edhrec_pages (key, data_json, etag, modified, fetched_at) "
        "VALUES (?, ?, ?, ?, ?)",
        (
            key,
            None if data is None else db.pack_json(data),
            reply.etag,
            reply.modified,
            int(time.time()),
        ),
    )


# Refreshing

# Lets one visitor at a time fetch a commander nobody has looked up yet
_first_look = threading.Lock()
_running: set[str] = set()
_running_lock = threading.Lock()


def _on_hold(key: str) -> bool:
    now = time.time()
    return client.get_state(f"retry:{key}") > now or client.get_state("paused_until") > now


def _attempt(key: str, fetch: Callable[[], None]) -> None:
    """Run a fetch, and leave it alone for a while if it fails for any reason, so a
    change on their side can't turn every page view into a request."""
    try:
        fetch()
    except Exception as e:
        client.set_state(f"retry:{key}", int(time.time()) + RETRY_AFTER)
        if isinstance(e, EdhrecUnavailable):
            raise
        raise EdhrecUnavailable(f"Could not read {key}") from e


def _spawn(work: Callable[[], None]) -> None:
    threading.Thread(target=work, daemon=True).start()


def _refresh_behind(key: str, fetch: Callable[[], None]) -> bool:
    """Refresh in the background. False when it's been failing and must wait."""
    if _on_hold(key):
        return False
    with _running_lock:
        if key in _running:
            return True
        _running.add(key)

    def work():
        try:
            _attempt(key, fetch)
        except EdhrecUnavailable:
            logger.warning(f"EDHREC refresh failed: {key}", exc_info=True)
        finally:
            with _running_lock:
                _running.discard(key)

    _spawn(work)
    return True


def _fetch_commander(slug: str) -> None:
    key = f"commander:{slug}"
    stored = _load(key)
    validators = (stored.etag, stored.modified) if stored and stored.data else (None, None)
    reply = client.get(client.PAGES_URL.format(f"commanders/{slug}"), *validators)
    if reply.missing:
        return _store(key, None, reply)
    if reply.content is None:
        return _store(key, stored.data if stored else None, reply)
    raw = json.loads(reply.content)
    if target := parse.redirect(raw):
        reply = client.get(client.PAGES_URL.format(f"commanders/{target}"))
        raw = json.loads(reply.content) if reply.content else None
        # these belong to the other page, so they can't be used to check this one
        reply.etag = reply.modified = None
    _store(key, parse.commander(raw) if raw else None, reply)


def _fetch_salt() -> None:
    cards: dict[str, tuple[float, int]] = {}
    path: Optional[str] = "top/salt"
    for _ in range(SALT_PAGES):
        reply = client.get(client.PAGES_URL.format(path))
        if reply.content is None:
            break
        page, path = parse.salt_page(json.loads(reply.content))
        for name, salt in page:
            cards.setdefault(card_key(name), (salt, len(cards) + 1))
        if path is None:
            break
    if not cards:
        raise ValueError("EDHREC's salt list came back empty")
    db.cache.execute(
        "INSERT OR REPLACE INTO edhrec_salt (card_key, salt, rank) VALUES "
        + ",".join("(?, ?, ?)" for _ in cards),
        tuple(v for key, (salt, rank) in cards.items() for v in (key, salt, rank)),
    )
    db.cache.execute(
        f"DELETE FROM edhrec_salt WHERE card_key NOT IN ({_marks(cards)})", tuple(cards)
    )
    _store("salt", {}, client.Reply())


def _fetch_feed() -> None:
    stored = _load("feed")
    validators = (stored.etag, stored.modified) if stored else (None, None)
    reply = client.get(client.FEED_URL, *validators)
    if reply.missing:
        raise ValueError("EDHREC's article feed is gone")
    for a in parse.feed(reply.content) if reply.content else []:
        db.cache.execute(
            "INSERT OR REPLACE INTO edhrec_articles "
            "(url, title, author, excerpt, image, published_at) VALUES (?, ?, ?, ?, ?, ?)",
            (a["url"], a["title"], a["author"], a["excerpt"], a["image"], a["published_at"]),
        )
        keys = {card_key(n) for n in a["cards"]} - BASICS
        if keys:
            db.cache.execute(
                "INSERT OR IGNORE INTO edhrec_article_cards (url, card_key) VALUES "
                + ",".join("(?, ?)" for _ in keys),
                tuple(v for key in keys for v in (a["url"], key)),
            )
    db.cache.execute(
        "DELETE FROM edhrec_articles WHERE published_at < date('now', ?)",
        (f"-{KEEP_ARTICLES_DAYS} days",),
    )
    db.cache.execute(
        "DELETE FROM edhrec_article_cards WHERE url NOT IN (SELECT url FROM edhrec_articles)"
    )
    _store("feed", {}, reply)


def _keep_fresh(key: str, max_age: int, fetch: Callable[[], None]) -> bool:
    """Refresh shared data that's old. True while the first copy is on its way."""
    stored = _load(key)
    if stored and not stored.older_than(max_age):
        return False
    return _refresh_behind(key, fetch) and stored is None and _load(key) is None


# Answers


def _marks(values: Iterable) -> str:
    return ",".join("?" for _ in values)


def _commander_page(slug: str) -> Optional[dict]:
    """A commander's page, or None if EDHREC has none. Only the first visitor to ask
    about a commander waits for it."""
    key = f"commander:{slug}"
    stored = _load(key)
    if stored is None:
        if not _first_look.acquire(timeout=client.MAX_WAIT_S):
            raise EdhrecUnavailable("Too many new commanders at once")
        try:
            # whoever was ahead may have fetched this one, or failed to
            stored = _load(key)
            if stored is None:
                if _on_hold(key):
                    raise EdhrecUnavailable("Waiting before trying again")
                _attempt(key, lambda: _fetch_commander(slug))
                stored = _load(key)
        finally:
            _first_look.release()
    elif stored.older_than(COMMANDER_MAX_AGE):
        _refresh_behind(key, lambda: _fetch_commander(slug))
    return stored.data if stored else None


def _find_commander(names: list[str]) -> Optional[dict]:
    slugs = sorted(s for n in names if (s := parse.slug(n)))
    if not slugs:
        return None
    # Partners share one page, listed under one order of their names
    orders = dict.fromkeys(["-".join(slugs), "-".join(reversed(slugs))])
    return next((page for s in orders if (page := _commander_page(s))), None)


def _salt_scores() -> dict[str, tuple[float, int]]:
    rows = db.cache.fetch_all("SELECT card_key, salt, rank FROM edhrec_salt")
    return {key: (salt, rank) for key, salt, rank in rows}


def _articles(deck: dict[str, str], commanders: set[str], page: Optional[dict]) -> list[dict]:
    """Articles about the commander, then ones mentioning the deck's cards.

    `deck` maps each card's key to its name."""
    rows = db.cache.fetch_all(
        "SELECT url, title, author, excerpt, image, published_at FROM edhrec_articles"
    )
    fields = ("url", "title", "author", "excerpt", "image", "published_at")
    stored = {row[0]: dict(zip(fields, row)) for row in rows}
    mentions: dict[str, list[str]] = {}
    spread: dict[str, int] = {}
    for key, url in db.cache.fetch_all(
        f"SELECT card_key, url FROM edhrec_article_cards WHERE card_key IN ({_marks(deck)})",
        tuple(deck),
    ):
        mentions.setdefault(url, []).append(key)
        spread[key] = spread.get(key, 0) + 1

    def weight(key: str) -> float:
        # a card few articles mention says more than one they all do
        return math.log(1 + len(stored) / spread[key]) * (4 if key in commanders else 1)

    def score(url: str) -> float:
        age = (date.today() - date.fromisoformat(stored[url]["published_at"])).days
        return sum(map(weight, mentions[url])) * 0.5 ** (max(age, 0) / ARTICLE_HALF_LIFE)

    def shown(article: dict, about_commander: bool) -> dict:
        keys = sorted(mentions.get(article["url"], []), key=weight, reverse=True)
        return {
            **article,
            "about_commander": about_commander,
            "mentions": [deck[k] for k in keys[:MAX_MENTIONS]],
            "mention_count": len(keys),
        }

    about = (page["articles"] if page else [])[:MAX_COMMANDER_ARTICLES]
    seen = {a["url"] for a in about}
    others = sorted((u for u in mentions if u in stored and u not in seen), key=score, reverse=True)
    return [shown(a, True) for a in about] + [
        shown(stored[u], False) for u in others[: MAX_ARTICLES - len(about)]
    ]


def for_deck(cards: list[str], commanders: list[str]) -> dict[str, Any]:
    deck = {card_key(n): n for n in [*commanders, *cards] if card_key(n) not in BASICS}
    page, status = None, "none"
    if commanders:
        try:
            page = _find_commander(commanders)
            status = "found" if page else "missing"
        except EdhrecUnavailable as e:
            logger.warning(f"No EDHREC page for {commanders}: {e}")
            status = "unavailable"
    pending = [
        name
        for name, waiting in (
            ("salt", _keep_fresh("salt", SALT_MAX_AGE, _fetch_salt)),
            ("articles", _keep_fresh("feed", FEED_MAX_AGE, _fetch_feed)),
        )
        if waiting
    ]
    salt = _salt_scores()

    def score(name: str) -> Optional[float]:
        return salt.get(card_key(name), (None,))[0]

    listed = page["cards"] if page else []
    listed = [c for c in listed if card_key(c["name"]) not in BASICS]
    salty = [
        {"name": name, "salt": salt[key][0], "rank": salt[key][1]}
        for key, name in deck.items()
        if key in salt
    ]
    return {
        "commander_status": status,
        "commander": {k: v for k, v in page.items() if k not in ("cards", "articles")}
        if page
        else None,
        "deck_size": len(deck),
        "in_common": sum(card_key(c["name"]) in deck for c in listed),
        "suggestions": [
            {**c, "salt": score(c["name"])} for c in listed if card_key(c["name"]) not in deck
        ],
        "salt": {
            "cards": sorted(salty, key=lambda c: c["rank"]),
            "ranked": len(salt),
        },
        "articles": _articles(deck, {card_key(n) for n in commanders}, page),
        "pending": pending,
    }
