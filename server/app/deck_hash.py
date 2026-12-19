import hashlib
from datetime import datetime
from collections.abc import Iterable

from itsdangerous import BadData, URLSafeTimedSerializer

from app import const

TOKEN_MAX_AGE_S = 60 * 60


def card_hash(names: Iterable[str]) -> str:
    return hashlib.sha256("\n".join(sorted(set(names))).encode()).hexdigest()


def issue_token(source: str, deck_id: str, hash: str) -> str | None:
    if not const.SESSION_SECRET:
        return None
    return URLSafeTimedSerializer(const.SESSION_SECRET, salt="deck-hash").dumps(
        [source, deck_id, hash]
    )


def read_token(token: str) -> tuple[str, str, str, datetime] | None:
    if not const.SESSION_SECRET:
        return None
    try:
        (source, deck_id, hash), issued = URLSafeTimedSerializer(
            const.SESSION_SECRET, salt="deck-hash"
        ).loads(token, max_age=TOKEN_MAX_AGE_S, return_timestamp=True)
    except (BadData, ValueError):
        return None
    return source, deck_id, hash, issued
