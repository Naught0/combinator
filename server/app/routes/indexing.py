from app.util import USER_NAME_RE, owner_key
import time
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException

from app import db, indexing
from app.auth import require_user
from app.sources.moxfield.api import MoxfieldError, moxfield_user_exists

router = APIRouter(prefix="/api/user/moxfield/{user_name}/index")
me_router = APIRouter(prefix="/api/me/index")


@me_router.get("")
def my_index(user: dict = Depends(require_user)):
    try:
        job = indexing.running_job_for(user["id"]) if db.cache.available else None
    except Exception:
        job = None
    return {"running": True, **job} if job else {"running": False}


def _status(user_name: str, fmt: Optional[str] = None) -> dict:
    """`fmt` is the format being viewed: its decks are the ones a scan should
    cover, so only those count as pending."""
    scope = "commander" if fmt == "commander" else "all"
    try:
        job = indexing.get_job(user_name) if db.cache.available else None
        pending = indexing.pending_count(user_name, scope) if db.cache.available else 0
    except Exception:
        job, pending = None, 0
    now = time.time()
    locked = bool(job and job["locked_until"] > now)
    return {
        "status": job["status"] if job else "none",
        "total": job["total"] if job else 0,
        "done": job["done"] if job else 0,
        "failed": job["failed"] if job else 0,
        "pending": pending,
        "locked_until": job["locked_until"] if locked else None,
        "scope": job["scope"] if job else None,
        "enabled": db.is_configured(),
    }


@router.get("")
def index_status(user_name: str, fmt: Optional[str] = None):
    return _status(owner_key(user_name), fmt)


@router.post("", status_code=202)
def start_index(
    user_name: str,
    scope: Literal["all", "commander"] = "all",
    user: dict = Depends(require_user),
):
    if not db.is_configured() or not db.cache.available:
        raise HTTPException(status_code=503, detail="Database not configured")
    if not USER_NAME_RE.fullmatch(user_name):
        raise HTTPException(status_code=404, detail="User not found")
    name = owner_key(user_name)
    try:
        if not moxfield_user_exists(name):
            raise HTTPException(status_code=404, detail="User not found")
    except MoxfieldError:
        raise HTTPException(status_code=502, detail="Could not reach Moxfield")

    running = indexing.running_jobs()
    if any(by == user["id"] for _, by in running):
        raise HTTPException(status_code=429, detail="You already have a scan running")
    if indexing.MAX_RUNNING_JOBS and len(running) >= indexing.MAX_RUNNING_JOBS:
        raise HTTPException(status_code=429, detail="Indexing is busy, try again soon")
    token = indexing.try_start(name, user["id"], scope)
    if token is None:
        raise HTTPException(status_code=409, detail=_status(name, scope))
    indexing.start_in_background(name, token)
    return _status(name, scope)
