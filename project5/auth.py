"""Sign-in: email and password, and Google when it is set up.

Passwords are hashed with scrypt (a slow, salted hash from Python's own
hashlib); the database never holds a password. Wrong passwords are limited
per email address. Google sign-in is the standard OAuth "authorization code"
flow and turns on only when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.
Signing in with Google also asks for Google Calendar (agents/google_calendar.py);
email users connect the calendar later through the same flow.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import re
import secrets
import time
import urllib.parse

import httpx

MIN_PASSWORD = 8
MAX_PASSWORD = 128
MAX_TRIES = 5  # wrong passwords per email in TRY_WINDOW seconds
TRY_WINDOW = 15 * 60
EMAIL = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$")

# scrypt settings: about 50 ms per check, 16 MB of memory.
N, R, P = 2**14, 8, 1

GOOGLE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO = "https://openidconnect.googleapis.com/v1/userinfo"
GOOGLE_REVOKE = "https://oauth2.googleapis.com/revoke"

# The narrowest Calendar scopes that do the job: make one calendar of its own
# and manage events only there, and see when the user is busy (not what).
CALENDAR_SCOPES = (
    "https://www.googleapis.com/auth/calendar.app.created",
    "https://www.googleapis.com/auth/calendar.freebusy",
)
SIGN_IN_SCOPES = ("openid", "email", "profile")

_tries: dict[str, list[float]] = {}


# ---------- passwords ----------

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=N, r=R, p=P, dklen=32)
    return f"scrypt${N}${R}${P}${base64.b64encode(salt).decode()}${base64.b64encode(digest).decode()}"


def check_password(password: str, stored: str) -> bool:
    try:
        kind, n, r, p, salt, digest = stored.split("$")
        if kind != "scrypt":
            return False
        got = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), n=int(n), r=int(r), p=int(p),
                             dklen=len(base64.b64decode(digest)))
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(got, base64.b64decode(digest))


def clean_email(email: str) -> str:
    return email.strip().lower()


def email_problem(email: str) -> str:
    return "" if EMAIL.match(email) and len(email) <= 254 else "Enter a valid email address."


def password_problem(password: str) -> str:
    if len(password) < MIN_PASSWORD:
        return "Use at least 8 characters for the password."
    if len(password) > MAX_PASSWORD:
        return "Keep the password under 128 characters."
    if password.isdigit() or password.isalpha():
        return "Mix letters with numbers or symbols."
    return ""


def name_problem(name: str) -> str:
    if not name.strip():
        return "Enter your name."
    return "Keep the name under 28 characters." if len(name.strip()) > 28 else ""


# ---------- too many wrong passwords ----------

def too_many_tries(email: str) -> bool:
    now = time.time()
    recent = [t for t in _tries.get(email, []) if now - t < TRY_WINDOW]
    _tries[email] = recent
    return len(recent) >= MAX_TRIES


def wrong_try(email: str) -> None:
    _tries.setdefault(email, []).append(time.time())


def clear_tries(email: str) -> None:
    _tries.pop(email, None)


# ---------- Google ----------

def google_enabled() -> bool:
    return bool(os.getenv("GOOGLE_CLIENT_ID", "").strip() and os.getenv("GOOGLE_CLIENT_SECRET", "").strip())


def configured_url() -> str:
    """The app's public address when one is set: PUBLIC_URL, or the address Render
    gives the service (RENDER_EXTERNAL_URL). Empty on a local run."""
    url = os.getenv("PUBLIC_URL", "").strip() or os.getenv("RENDER_EXTERNAL_URL", "").strip()
    return url.rstrip("/")


def public_url(fallback: str = "") -> str:
    """The address people open the app at, without a trailing slash."""
    return (configured_url() or fallback or "http://localhost:3000").rstrip("/")


def google_redirect_uri(base: str) -> str:
    return f"{base}/auth/google/callback"


def google_start(base: str, state: str, *, calendar_only: bool = False, consent: bool = False,
                 login_hint: str = "") -> str:
    """The Google consent page address.

    Sign-in asks for the profile and the calendar together; the calendar
    connect (for email accounts) asks for the calendar only. consent=True
    makes Google send a refresh token again (it does so only on consent)."""
    scopes = (("openid", "email") if calendar_only else SIGN_IN_SCOPES) + CALENDAR_SCOPES
    query = {
        "client_id": os.getenv("GOOGLE_CLIENT_ID", "").strip(),
        "redirect_uri": google_redirect_uri(base),
        "response_type": "code",
        "scope": " ".join(scopes),
        "state": state,
        "access_type": "offline",  # a refresh token, so the calendar keeps syncing
        "include_granted_scopes": "true",
        "prompt": "consent" if consent or calendar_only else "select_account",
    }
    if login_hint:
        query["login_hint"] = login_hint
    return f"{GOOGLE_AUTH}?{urllib.parse.urlencode(query)}"


def calendar_granted(scope: str) -> bool:
    """Whether the user left both calendar boxes ticked on Google's consent page."""
    granted = set(scope.split())
    return all(s in granted for s in CALENDAR_SCOPES)


async def google_tokens(code: str, base: str, http: httpx.AsyncClient | None = None) -> dict:
    """Swaps the code from Google for tokens: access_token, refresh_token (first consent only), scope."""
    own = http is None
    http = http or httpx.AsyncClient(timeout=15)
    try:
        response = await http.post(GOOGLE_TOKEN, data={
            "code": code,
            "client_id": os.getenv("GOOGLE_CLIENT_ID", "").strip(),
            "client_secret": os.getenv("GOOGLE_CLIENT_SECRET", "").strip(),
            "redirect_uri": google_redirect_uri(base),
            "grant_type": "authorization_code",
        })
        response.raise_for_status()
        return response.json()
    finally:
        if own:
            await http.aclose()


async def google_userinfo(access_token: str, http: httpx.AsyncClient | None = None) -> dict:
    """The signed-in Google user: sub (id), email, email_verified, given_name, picture."""
    own = http is None
    http = http or httpx.AsyncClient(timeout=15)
    try:
        info = await http.get(GOOGLE_USERINFO, headers={"Authorization": f"Bearer {access_token}"})
        info.raise_for_status()
        return info.json()
    finally:
        if own:
            await http.aclose()


async def google_profile(code: str, base: str, http: httpx.AsyncClient | None = None) -> dict:
    """Code -> the user's profile, with the token response under "_tokens"."""
    tokens = await google_tokens(code, base, http)
    info = await google_userinfo(tokens["access_token"], http)
    return {**info, "_tokens": tokens}


async def refresh_access(refresh_token: str, http: httpx.AsyncClient) -> tuple[str, float]:
    """A fresh access token (and its lifetime in seconds) from a saved refresh token."""
    response = await http.post(GOOGLE_TOKEN, data={
        "client_id": os.getenv("GOOGLE_CLIENT_ID", "").strip(),
        "client_secret": os.getenv("GOOGLE_CLIENT_SECRET", "").strip(),
        "refresh_token": refresh_token,
        "grant_type": "refresh_token",
    })
    response.raise_for_status()
    body = response.json()
    return body["access_token"], float(body.get("expires_in", 3600))


async def revoke(token: str) -> None:
    """Tells Google to forget the app's access (Disconnect). Errors are ignored."""
    try:
        async with httpx.AsyncClient(timeout=10) as http:
            await http.post(GOOGLE_REVOKE, data={"token": token})
    except httpx.HTTPError:
        pass
