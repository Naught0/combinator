from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator

from app import db
from app.auth import require_db, require_user
from app.util import USER_NAME_RE, owner_key

router = APIRouter(prefix="/api/me/favorites", dependencies=[Depends(require_db)])

Kind = Literal["deck", "user"]
MAX_FAVORITES = 100


def _key(kind: Kind, value: str) -> str:
    """Usernames ignore case; deck ids don't."""
    return owner_key(value) if kind == "user" else value


class Favorite(BaseModel):
    kind: Kind
    # a Moxfield username, or "source/id" for a deck ("paste/id" for a saved list)
    value: str = Field(min_length=1, max_length=250)
    title: Optional[str] = Field(default=None, max_length=200)

    @model_validator(mode="after")
    def _known_value(self):
        if self.kind == "user":
            if not USER_NAME_RE.fullmatch(self.value):
                raise ValueError("Not a username")
            return self
        source, _, deck_id = self.value.partition("/")
        if source not in ("moxfield", "archidekt", "mtggoldfish", "paste"):
            raise ValueError("Unknown deck source")
        if not deck_id or any(c in deck_id for c in "/?#\\"):
            raise ValueError("Not a deck id")
        return self


@router.get("")
def list_favorites(user: dict = Depends(require_user)):
    # A pasted list can be renamed or deleted after it was favorited
    rows = db.fetch_all(
        "SELECT f.kind, f.value, COALESCE(s.name, f.title) FROM user_favorites f "
        "LEFT JOIN saved_decks s ON f.kind = 'deck' AND s.user_id = f.user_id "
        "AND s.source = 'paste' AND f.value = 'paste/' || s.id "
        "WHERE f.user_id = ? AND (s.id IS NOT NULL OR f.kind = 'user' "
        "OR f.value NOT LIKE 'paste/%') "
        "ORDER BY f.created_at DESC, f.rowid DESC",
        (user["id"],),
    )
    return [{"kind": r[0], "value": r[1], "title": r[2]} for r in rows]


@router.put("", status_code=204)
def add_favorite(body: Favorite, user: dict = Depends(require_user)):
    key = _key(body.kind, body.value)
    others = db.fetch_one(
        "SELECT COUNT(*) FROM user_favorites WHERE user_id = ? "
        "AND NOT (kind = ? AND value = ?)",
        (user["id"], body.kind, key),
    )
    if others and others[0] >= MAX_FAVORITES:
        raise HTTPException(
            status_code=400, detail=f"You can have up to {MAX_FAVORITES} favorites"
        )
    db.execute(
        "INSERT INTO user_favorites (user_id, kind, value, title, created_at) "
        "VALUES (?, ?, ?, ?, strftime('%Y-%m-%d %H:%M:%f', 'now')) "
        "ON CONFLICT(user_id, kind, value) DO UPDATE SET title = excluded.title",
        (user["id"], body.kind, key, body.title or body.value),
    )


@router.delete("", status_code=204)
def remove_favorite(kind: Kind, value: str, user: dict = Depends(require_user)):
    db.execute(
        "DELETE FROM user_favorites WHERE user_id = ? AND kind = ? AND value = ?",
        (user["id"], kind, _key(kind, value)),
    )
