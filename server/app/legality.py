"""Which of a deck's combos its format allows, as the deck page works it out
(frontend/src/DeckFormat.tsx)."""

import json
import re
from collections import Counter
from typing import Optional


def _legality_key(format: str) -> str:
    return re.sub(r"_(\w)", lambda m: m[1].upper(), format)


def count_illegal(results: dict) -> str:
    """How many of the included combos each format bans, as JSON: {"commander": 2}"""
    counts: Counter[str] = Counter()
    for combo in results.get("included") or []:
        legalities = combo.get("legalities") if isinstance(combo, dict) else None
        if isinstance(legalities, dict):
            counts.update(key for key, legal in legalities.items() if legal is False)
    return json.dumps(counts, separators=(",", ":"))


def legal_count(total: int, illegal_json: Optional[str], format: Optional[str]) -> int:
    """Combos left once those the format bans are out; all of them with no format."""
    if not format or not illegal_json:
        return total
    return total - json.loads(illegal_json).get(_legality_key(format), 0)
