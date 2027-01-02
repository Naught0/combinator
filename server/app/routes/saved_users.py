from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, StringConstraints

from app import db
from app.auth import require_db, require_user
from app.routes.history import SAVED_USER
from app.util import USER_NAME_RE, iso_utc, owner_key

router = APIRouter(prefix="/api/me/users", dependencies=[Depends(require_db)])

MAX_SAVED_USERS = 200


class SavedUser(BaseModel):
    """A Moxfield user, kept as its own kind of row in user_history."""

    name: Annotated[str, StringConstraints(pattern=f"^{USER_NAME_RE.pattern}$")]


@router.get("")
def list_saved_users(user: dict = Depends(require_user)):
    rows = db.fetch_all(
        "SELECT COALESCE(title, value), visited_at FROM user_history "
        "WHERE user_id = ? AND kind = ? ORDER BY visited_at DESC, rowid DESC",
        (user["id"], SAVED_USER),
        row=tuple[str, str],
    )
    return [{"name": r[0], "saved_at": iso_utc(r[1])} for r in rows]


@router.put("", status_code=204)
def save_user(body: SavedUser, user: dict = Depends(require_user)):
    key = owner_key(body.name)
    others = db.fetch_one(
        "SELECT COUNT(*) FROM user_history WHERE user_id = ? AND kind = ? AND value != ?",
        (user["id"], SAVED_USER, key),
        row=tuple[int],
    )
    if others and others[0] >= MAX_SAVED_USERS:
        raise HTTPException(
            status_code=400, detail=f"You can save up to {MAX_SAVED_USERS} people"
        )
    db.execute(
        "INSERT INTO user_history (user_id, kind, value, title, source, visited_at) "
        "VALUES (?, ?, ?, ?, 'moxfield', strftime('%Y-%m-%d %H:%M:%f', 'now')) "
        "ON CONFLICT(user_id, kind, value) DO UPDATE SET title = excluded.title",
        (user["id"], SAVED_USER, key, body.name),
    )


@router.delete("", status_code=204)
def remove_saved_user(name: str, user: dict = Depends(require_user)):
    db.execute(
        "DELETE FROM user_history WHERE user_id = ? AND kind = ? AND value = ?",
        (user["id"], SAVED_USER, owner_key(name)),
    )
