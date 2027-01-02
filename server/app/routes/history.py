from typing import Literal, NamedTuple, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app import db
from app.auth import require_db, require_user
from app.util import iso_utc

router = APIRouter(prefix="/api/me/history")

Kind = Literal["deck", "user", "url"]
MAX_PER_KIND = 50
# Saved users share the table (see saved_users.py) but aren't history: never
# list, cap or clear them here
SAVED_USER = "saved_user"


class HistoryRow(NamedTuple):
    kind: Kind
    value: str
    title: Optional[str]
    source: Optional[str]
    visited_at: str


class HistoryEntry(BaseModel):
    kind: Kind
    value: str = Field(min_length=1, max_length=500)
    title: Optional[str] = Field(default=None, max_length=200)
    source: Optional[str] = Field(default=None, max_length=50)


@router.get("", dependencies=[Depends(require_db)])
def list_history(kind: Optional[Kind] = None, user: dict = Depends(require_user)):
    sql = "SELECT kind, value, title, source, visited_at FROM user_history WHERE user_id = ? AND kind != ?"
    params: tuple = (user["id"], SAVED_USER)
    if kind:
        sql += " AND kind = ?"
        params += (kind,)
    sql += " ORDER BY visited_at DESC, rowid DESC"
    seen: dict[str, int] = {}
    out = []
    for r in db.fetch_all(sql, params, row=HistoryRow):
        seen[r.kind] = seen.get(r.kind, 0) + 1
        if seen[r.kind] <= MAX_PER_KIND:
            out.append({**r._asdict(), "visited_at": iso_utc(r.visited_at)})
    return out


@router.put("", status_code=204, dependencies=[Depends(require_db)])
def put_history(body: HistoryEntry, user: dict = Depends(require_user)):
    db.execute(
        "INSERT INTO user_history (user_id, kind, value, title, source, visited_at) "
        "VALUES (?, ?, ?, ?, ?, strftime('%Y-%m-%d %H:%M:%f', 'now')) "
        "ON CONFLICT(user_id, kind, value) DO UPDATE SET "
        "title = excluded.title, source = excluded.source, "
        "visited_at = excluded.visited_at",
        (user["id"], body.kind, body.value, body.title, body.source),
    )
    db.execute(
        "DELETE FROM user_history WHERE user_id = ? AND kind = ? AND rowid NOT IN ("
        "SELECT rowid FROM user_history WHERE user_id = ? AND kind = ? "
        "ORDER BY visited_at DESC, rowid DESC LIMIT ?)",
        (user["id"], body.kind, user["id"], body.kind, MAX_PER_KIND),
    )


@router.delete("", status_code=204, dependencies=[Depends(require_db)])
def delete_history(
    kind: Optional[Kind] = None,
    value: Optional[str] = None,
    user: dict = Depends(require_user),
):
    if value is not None and kind is None:
        raise HTTPException(status_code=400, detail="value requires kind")
    sql = "DELETE FROM user_history WHERE user_id = ? AND kind != ?"
    params: tuple = (user["id"], SAVED_USER)
    if kind:
        sql += " AND kind = ?"
        params += (kind,)
    if value is not None:
        sql += " AND value = ?"
        params += (value,)
    db.execute(sql, params)
