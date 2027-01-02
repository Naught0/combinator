"""EDHREC data for a deck: stored for everyone, and refreshed only when it's viewed."""

import json
import re
import threading
import time
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from functools import partial
from typing import Any, NamedTuple, Optional

from app import db
from app.card_list import card_key
from app.logs import logger
from app.sources.edhrec import client, parse
from app.sources.edhrec.client import EdhrecUnavailable
from app.util import front_name

DAY = 24 * 60 * 60
COMMANDER_MAX_AGE = 7 * DAY
SALT_MAX_AGE = 30 * DAY
CARD_MAX_AGE = 30 * DAY
FEED_MAX_AGE = DAY // 2
# How long to leave something alone after it failed
RETRY_AFTER = 60 * 60

SALT_PAGES = 5
KEEP_ARTICLES_DAYS = 365
MAX_ARTICLES = 4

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


class PageRow(NamedTuple):
    data_json: Optional[str]
    etag: Optional[str]
    modified: Optional[str]
    fetched_at: int


class ArticleRow(NamedTuple):
    url: str
    title: str
    author: Optional[str]
    excerpt: Optional[str]
    image: Optional[str]
    published_at: str
    card_key: str


def _load(key: str) -> Optional[Page]:
    row = db.cache.fetch_one(
        "SELECT data_json, etag, modified, fetched_at FROM edhrec_pages WHERE key = ?",
        (key,),
        row=PageRow,
    )
    if row is None:
        return None
    data = db.unpack_json(row.data_json) if row.data_json else None
    return Page(data, row.etag, row.modified, row.fetched_at)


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


def _fetch_card(slug: str) -> None:
    """Only the articles about a card are kept."""
    key = f"card:{slug}"
    stored = _load(key)
    validators = (stored.etag, stored.modified) if stored and stored.data else (None, None)
    reply = client.get(client.PAGES_URL.format(f"cards/{slug}"), *validators)
    if reply.content is None:
        return _store(key, None if reply.missing or not stored else stored.data, reply)
    _store(key, {"articles": parse.page_articles(json.loads(reply.content))}, reply)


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


def _names(title: str, card: str) -> bool:
    return bool(re.search(rf"(?<!\w){re.escape(front_name(card))}(?!\w)", title, re.IGNORECASE))


def _articles(
    deck: dict[str, str], commanders: list[str], page: Optional[dict], focus: list[str]
) -> list[dict]:
    """The few articles closest to this deck, each with the card it's `about`.

    Closest first: titles naming the commander or a focus card, titles naming another
    of the deck's cards, what EDHREC lists for the commander, then for the focus cards,
    then new articles that mention any of those. `deck` maps card keys to names."""
    found: dict[str, tuple[int, dict]] = {}

    def offer(article: dict, about: str, tier: int) -> None:
        subject = next((n for n in [*commanders, *focus] if _names(article["title"], n)), None)
        if subject:
            about, tier = subject, 0
        if article["url"] not in found or tier < found[article["url"]][0]:
            found[article["url"]] = (tier, {**article, "about": about})

    for article in page["articles"] if page else []:
        offer(article, commanders[0], 2)
    for name in focus:
        stored = _load(f"card:{parse.slug(name)}")
        for article in stored.data["articles"] if stored and stored.data else []:
            offer(article, name, 3)
    subjects = {card_key(n) for n in [*commanders, *focus]}
    for row in db.cache.fetch_all(
        "SELECT a.url, a.title, a.author, a.excerpt, a.image, a.published_at, c.card_key "
        "FROM edhrec_article_cards c JOIN edhrec_articles a ON a.url = c.url "
        f"WHERE c.card_key IN ({_marks(deck)})",
        tuple(deck),
        row=ArticleRow,
    ):
        article = row._asdict()
        key = article.pop("card_key")
        if _names(article["title"], deck[key]):
            offer(article, deck[key], 1)
        elif key in subjects:
            offer(article, deck[key], 4)
    newest = sorted(found.values(), key=lambda f: f[1]["published_at"], reverse=True)
    return [article for _, article in sorted(newest, key=lambda f: f[0])[:MAX_ARTICLES]]


def for_deck(cards: list[str], commanders: list[str], focus: list[str]) -> dict[str, Any]:
    """`focus` is the deck's few most important cards, to find articles about."""
    deck = {card_key(n): n for n in [*commanders, *cards] if card_key(n) not in BASICS}
    leaders = {card_key(n) for n in commanders}
    focus = [n for n in focus if card_key(n) in deck and card_key(n) not in leaders]
    page, status = None, "none"
    if commanders:
        try:
            page = _find_commander(commanders)
            status = "found" if page else "missing"
        except EdhrecUnavailable as e:
            logger.warning(f"No EDHREC page for {commanders}: {e}")
            status = "unavailable"
    salt_pending = _keep_fresh("salt", SALT_MAX_AGE, _fetch_salt)
    # a list, not a generator: every one of them should get started
    articles_pending = [
        _keep_fresh("feed", FEED_MAX_AGE, _fetch_feed),
        *(
            _keep_fresh(f"card:{slug}", CARD_MAX_AGE, partial(_fetch_card, slug))
            for n in focus
            if (slug := parse.slug(n))
        ),
    ]
    rows = db.cache.fetch_all(
        "SELECT card_key, salt FROM edhrec_salt ORDER BY rank", row=tuple[str, float]
    )
    scores = dict(rows)
    return {
        "commander_status": status,
        "commander": page,
        "played": [
            c for c in (page["cards"] if page else []) if card_key(c["name"]) not in BASICS
        ],
        "salt": {
            "cards": [{"name": deck[k], "salt": s} for k, s in scores.items() if k in deck],
            "scores": scores,
        },
        "articles": _articles(deck, commanders, page, focus),
        "pending": (["salt"] if salt_pending else [])
        + (["articles"] if any(articles_pending) else []),
    }
