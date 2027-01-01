import json
from typing import Literal, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from app import db
from app.auth import require_db, require_user

router = APIRouter(prefix="/api/me/settings", dependencies=[Depends(require_db)])


class Settings(BaseModel):
    """The site's settings, named as in the browser's localStorage. Ones left out
    were never changed; unknown ones, say from a newer page, are dropped."""

    cardPreviewSize: Optional[int] = Field(default=None, ge=100, le=1000)
    hoverPreviews: Optional[bool] = None
    previewPosition: Optional[
        Literal[
            "top-left",
            "top",
            "top-right",
            "left",
            "center",
            "right",
            "bottom-left",
            "bottom",
            "bottom-right",
        ]
    ] = None
    layout: Optional[Literal["grid", "list"]] = None
    showImages: Optional[bool] = None
    showListImages: Optional[bool] = None
    expandAll: Optional[bool] = None
    alwaysExpandSteps: Optional[bool] = None
    showIllegal: Optional[bool] = None


@router.get("")
def get_settings(user: dict = Depends(require_user)):
    row = db.fetch_one(
        "SELECT settings_json FROM users WHERE id = ?",
        (user["id"],),
        row=tuple[Optional[str]],
    )
    return json.loads(row[0]) if row and row[0] else {}


@router.patch("", status_code=204)
def update_settings(body: Settings, user: dict = Depends(require_user)):
    """Save the settings sent and keep the rest. Merged in one statement, so two
    devices saving at once can't undo each other."""
    db.execute(
        "UPDATE users SET settings_json = json_patch(COALESCE(settings_json, '{}'), ?) "
        "WHERE id = ?",
        (body.model_dump_json(exclude_none=True), user["id"]),
    )
