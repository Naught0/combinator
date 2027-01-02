import time
from typing import NamedTuple, Optional

from fastapi import Depends, HTTPException, Request
from itsdangerous import BadSignature, URLSafeSerializer

from app import const, db
from app.logs import logger

COOKIE_NAME = "session"
SESSION_TTL = 60 * 60 * 24 * 30


class SessionRow(NamedTuple):
    id: int
    username: str
    avatar: Optional[str]
    discord_id: str
    expires_at: int
    created_at: str


def serializer(salt: str = "session") -> URLSafeSerializer:
    return URLSafeSerializer(const.SESSION_SECRET, salt=salt)


def get_optional_user(request: Request) -> Optional[dict]:
    if not (db.is_configured() and const.SESSION_SECRET):
        return None
    raw = request.cookies.get(COOKIE_NAME)
    if not raw:
        return None
    try:
        session_id = serializer().loads(raw)
    except BadSignature:
        return None
    try:
        row = db.fetch_one(
            "SELECT u.id, u.username, u.avatar, u.discord_id, s.expires_at, u.created_at "
            "FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? "
            "AND u.deleted_at IS NULL",
            (session_id,),
            row=SessionRow,
        )
    except Exception:
        logger.exception("Session lookup failed; treating request as logged out")
        return None
    if not row or row.expires_at < time.time():
        return None
    return {
        "id": row.id,
        "username": row.username,
        "avatar": row.avatar,
        "discord_id": row.discord_id,
        "created_at": row.created_at,
    }


def require_db() -> None:
    if not db.is_configured():
        raise HTTPException(status_code=503, detail="Database not configured")


def require_cache() -> None:
    if not db.cache.available:
        raise HTTPException(status_code=503, detail="Cache database unavailable")


def require_user(user: Optional[dict] = Depends(get_optional_user)) -> dict:
    if user is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user
