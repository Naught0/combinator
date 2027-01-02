"""Parse a pasted deck list into card names and quantities."""

import re
from collections.abc import Iterator
from dataclasses import dataclass
from typing import Optional

from app.util import front_name

MAX_CARDS = 1000

QUANTITY_RE = re.compile(r"^(SB:\s*)?(?:(\d{1,4})\s*[xX]?\s+)?(.+)$")
# Everything exporters put after a name: "(CMM) 123 *F*", "[Ramp]", "#tag"
SUFFIX_RE = re.compile(r"\s+(?:\([A-Za-z0-9]{2,6}\)(?=\s|$)|\[|\*[A-Za-z]+\*|#|\^).*$")
HEADER_COUNT_RE = re.compile(r"\s*\(\d+\)\s*:?$")

SKIPPED_SECTIONS = {"maybeboard", "maybe", "considering", "tokens", "token", "about"}
COMMANDER_SECTIONS = {"commander", "commanders"}
SECTIONS = (
    SKIPPED_SECTIONS
    | COMMANDER_SECTIONS
    | {
        "deck",
        "main",
        "mainboard",
        "maindeck",
        "main deck",
        "sideboard",
        "companion",
        "creature",
        "creatures",
        "instant",
        "instants",
        "sorcery",
        "sorceries",
        "artifact",
        "artifacts",
        "enchantment",
        "enchantments",
        "planeswalker",
        "planeswalkers",
        "battle",
        "battles",
        "land",
        "lands",
    }
)


OTHER_BOARDS = {"sideboard", "companion"}


@dataclass
class Entry:
    """One card line of a list."""

    line: int
    name: str
    quantity: int
    section: str


def _entries(lines: list[str]) -> Iterator[Entry]:
    section = ""
    for i, raw in enumerate(lines):
        line = raw.strip()
        if not line:
            # Commanders are followed by a gap, with or without a next header
            if section in COMMANDER_SECTIONS:
                section = ""
            continue
        if line.startswith(("//", "#")):
            continue
        header = HEADER_COUNT_RE.sub("", line).rstrip(": ").lower()
        if header in SECTIONS:
            section = header
            continue
        if section in SKIPPED_SECTIONS:
            continue
        match = QUANTITY_RE.match(line)
        name = SUFFIX_RE.sub("", match[3]).strip() if match else ""
        if name:
            board = "sideboard" if match[1] else section
            yield Entry(i, name, int(match[2] or 1), board)


def parse_card_list(text: str) -> dict[str, int]:
    """Card name -> quantity in list order, with commanders moved to the front.

    Comments, section headers and maybeboard/token sections are left out."""
    quantities: dict[str, int] = {}
    entries = sorted(
        _entries(text.splitlines()), key=lambda e: e.section not in COMMANDER_SECTIONS
    )
    for e in entries:
        quantities[e.name] = quantities.get(e.name, 0) + e.quantity
    return quantities


def card_key(name: str) -> str:
    """How a name typed in a list is compared with a card's full name."""
    return front_name(name).lower()


def set_quantities(text: str, changes: dict[str, int]) -> str:
    """The list with these cards at these quantities, 0 taking a card out.

    Everything else (order, comments, set codes) stays as the user wrote it."""
    lines = text.splitlines()
    wanted = {card_key(name): quantity for name, quantity in changes.items()}
    dropped: set[int] = set()
    placed: set[str] = set()
    last_main: Optional[int] = None
    for e in _entries(lines):
        key = card_key(e.name)
        if key in wanted:
            if wanted[key] == 0 or key in placed:
                dropped.add(e.line)
            else:
                match = QUANTITY_RE.match(lines[e.line].strip())
                lines[e.line] = f"{match[1] or ''}{wanted[key]} {match[3]}"
                placed.add(key)
        if e.section not in COMMANDER_SECTIONS | OTHER_BOARDS:
            last_main = e.line
    added = [
        f"{quantity} {name}"
        for name, quantity in changes.items()
        if quantity and card_key(name) not in placed
    ]
    if added and last_main is None and any(line.strip() for line in lines):
        # Only commanders or a sideboard so far: start the main deck above them
        added = ["Deck", *added, ""]
    at = 0 if last_main is None else last_main + 1
    out: list[str] = []
    for i, line in enumerate([*lines, ""]):
        if i == at:
            out += added
        if i < len(lines) and i not in dropped:
            out.append(line)
    return "\n".join(out)


def unmatched_names(wanted: list[str], found: list[str]) -> list[str]:
    """The wanted names with no card; a two-part card matches by either half too."""
    known: set[str] = set()
    for name in found:
        known.add(name.lower())
        known.update(half.strip().lower() for half in name.split("//"))
    return [n for n in wanted if n.lower() not in known]
