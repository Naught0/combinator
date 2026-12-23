import re
from datetime import datetime, timezone
from functools import reduce
from typing import Any, Hashable

from app.const import FORMAT_ALIASES
from app.models.api import Source


def parse_utc(value: str) -> datetime:
    """Parse an ISO timestamp (trailing Z, offset or naive SQLite UTC) as an aware datetime."""
    parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


USER_NAME_RE = re.compile(r"[A-Za-z0-9_.-]{1,64}")


def owner_key(name: str) -> str:
    """Canonical form of a deck-site username for keys and lookups."""
    return name.strip().lower()


def front_name(name: str) -> str:
    """The first half of a two-part card name, or the whole of any other."""
    return name.split("//")[0].strip()


def iso_utc(value: str) -> str:
    """SQLite's UTC 'YYYY-MM-DD HH:MM:SS[.fff]' as an ISO string clients parse as UTC."""
    return value.replace(" ", "T") + "Z"


def chunk_array(lst: list, n: int):
    """https://www.geeksforgeeks.org/break-list-chunks-size-n-python/

    Args:
        l (list): The list to chunk
        n (int): the max chunk size

    Yields:
        List[any]
    """
    for i in range(0, len(lst), n):
        yield lst[i : i + n]


def dig(d: dict, *keys: list[Hashable], default=None):
    """Dig for a value in a dict. Behaves similarly to ruby's `Hash.dig` method

    Args:
        d (dict)
        default (any)

    Returns:
        Union[Any, None]
    """
    try:
        return reduce(dict.get, keys, d)
    except:
        return default


def digs(d: dict, keys_to_split: str, default: Any = None, delim: str = "."):
    """Like `dig` but takes a string which is split on a delimiter (`.` by default)

    Args:
        d (dict):
        keys_to_split (str): Delimited string containing individual keys to drill for in the dict
        default (Any, optional): The value returned if the keys do not yield a valute
        delim (str, optional): The delimiting value on which the key string is split

    Returns:
        Any
    """
    return dig(d, *keys_to_split.split(delim), default=default)


def extract(d: dict, *keys) -> dict:
    """Return a subset of key-value pairs akin to ruby's Hash#slice method

    Args:
        d (dict)

    Returns:
        dict
    """
    return {k: v for k, v in d.items() if k in keys}


def normalize_format(fmt: str | None) -> str | None:
    """Map a deck site's format name to a Commander Spellbook `legal:` format."""
    if not fmt:
        return None
    return FORMAT_ALIASES.get("".join(c for c in fmt.lower() if c.isalnum()))
