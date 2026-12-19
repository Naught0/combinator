import os
import secrets
import time
from typing import Optional
from urllib.parse import urlencode

import requests
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse, Response
from itsdangerous import BadSignature

from app import const, db
from app.auth import (
    COOKIE_NAME,
    SESSION_TTL,
    get_optional_user,
    require_user,
    serializer,
)
from app.util import iso_utc

router = APIRouter(prefix="/api/auth")

DISCORD_API = "https://discord.com/api"
IS_DEV = const.IS_DEV


def _require_enabled():
    if not (
        db.is_configured()
        and const.SESSION_SECRET
        and const.DISCORD_CLIENT_ID
        and const.DISCORD_CLIENT_SECRET
        and const.DISCORD_REDIRECT_URI
    ):
        raise HTTPException(status_code=503, detail="Login is not configured")


def _avatar_url(discord_id: str, avatar: Optional[str]) -> Optional[str]:
    if not avatar:
        return None
    return f"https://cdn.discordapp.com/avatars/{discord_id}/{avatar}.png"


@router.get("/discord/login")
def discord_login():
    _require_enabled()
    state = secrets.token_urlsafe(24)
    now = int(time.time())
    db.execute("DELETE FROM oauth_states WHERE expires_at < ?", (now,))
    db.execute(
        "INSERT INTO oauth_states (state, expires_at) VALUES (?, ?)", (state, now + 600)
    )
    query = urlencode(
        {
            "client_id": const.DISCORD_CLIENT_ID,
            "redirect_uri": const.DISCORD_REDIRECT_URI,
            "response_type": "code",
            "scope": "identify",
            "state": state,
        }
    )
    return RedirectResponse(f"{DISCORD_API}/oauth2/authorize?{query}")


@router.get("/discord/callback")
def discord_callback(
    request: Request, code: str = "", state: str = "", error: str = ""
):
    _require_enabled()
    if error:
        return RedirectResponse(f"{const.FRONTEND_URL}/?login=failed")
    # State is stored server-side (single use) so the check doesn't depend on a
    # browser cookie surviving the round trip through Discord.
    row = db.fetch_one("SELECT expires_at FROM oauth_states WHERE state = ?", (state,)) if state else None
    if row:
        db.execute("DELETE FROM oauth_states WHERE state = ?", (state,))
    if not code or not row or row[0] < int(time.time()):
        raise HTTPException(status_code=400, detail="Invalid OAuth state")

    failed = RedirectResponse(f"{const.FRONTEND_URL}/?login=failed")
    try:
        token_resp = requests.post(
            f"{DISCORD_API}/oauth2/token",
            data={
                "client_id": const.DISCORD_CLIENT_ID,
                "client_secret": const.DISCORD_CLIENT_SECRET,
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": const.DISCORD_REDIRECT_URI,
            },
            timeout=10,
        )
        if not token_resp.ok:
            return failed
        me_resp = requests.get(
            f"{DISCORD_API}/users/@me",
            headers={"Authorization": f"Bearer {token_resp.json().get('access_token')}"},
            timeout=10,
        )
        if not me_resp.ok:
            return failed
        me = me_resp.json()
    except requests.RequestException:
        return failed

    existing = db.fetch_one(
        "SELECT deleted_at FROM users WHERE discord_id = ?", (me["id"],)
    )
    if existing and existing[0]:
        resp = RedirectResponse(f"{const.FRONTEND_URL}/?login=deleted")
        return resp

    db.execute(
        "INSERT INTO users (discord_id, username, avatar) VALUES (?, ?, ?) "
        "ON CONFLICT(discord_id) DO UPDATE SET "
        "username = excluded.username, avatar = excluded.avatar",
        (me["id"], me.get("global_name") or me["username"], me.get("avatar")),
    )
    row = db.fetch_one("SELECT id FROM users WHERE discord_id = ?", (me["id"],))
    db.execute("DELETE FROM sessions WHERE expires_at < ?", (int(time.time()),))
    session_id = secrets.token_urlsafe(32)
    db.execute(
        "INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)",
        (session_id, row[0], int(time.time()) + SESSION_TTL),
    )

    resp = RedirectResponse(const.FRONTEND_URL)
    resp.set_cookie(
        COOKIE_NAME,
        serializer().dumps(session_id),
        max_age=SESSION_TTL,
        httponly=True,
        secure=not IS_DEV,
        samesite="lax",
    )
    return resp


@router.get("/me")
def me(user: Optional[dict] = Depends(get_optional_user)):
    if user is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return {
        "id": user["id"],
        "username": user["username"],
        "avatar_url": _avatar_url(user["discord_id"], user["avatar"]),
        "created_at": iso_utc(user["created_at"]),
    }


@router.delete("/me", status_code=204)
def delete_me(user: dict = Depends(require_user)):
    db.execute("UPDATE users SET deleted_at = datetime('now') WHERE id = ?", (user["id"],))
    db.execute("DELETE FROM sessions WHERE user_id = ?", (user["id"],))
    db.execute("DELETE FROM user_history WHERE user_id = ?", (user["id"],))
    resp = Response(status_code=204)
    resp.delete_cookie(COOKIE_NAME)
    return resp


@router.post("/logout")
def logout(request: Request):
    raw = request.cookies.get(COOKIE_NAME)
    if raw and db.is_configured() and const.SESSION_SECRET:
        try:
            db.execute("DELETE FROM sessions WHERE id = ?", (serializer().loads(raw),))
        except BadSignature:
            pass
    resp = JSONResponse({"ok": True})
    resp.delete_cookie(COOKIE_NAME)
    return resp
