"""Sign-in: email and password, and Google when it is set up.

Passwords are hashed with scrypt (a slow, salted hash from Python's own
hashlib); the database never holds a password. Wrong passwords are limited
per email address. Google sign-in is the standard OAuth "authorization code"
flow and turns on only when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.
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
STATE_SECONDS = 600

_tries: dict[str, list[float]] = {}
_states: dict[str, float] = {}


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


def public_url(fallback: str = "") -> str:
    """The address people open the app at (PUBLIC_URL), without a trailing slash."""
    return (os.getenv("PUBLIC_URL", "").strip() or fallback or "http://localhost:3000").rstrip("/")


def google_redirect_uri(base: str) -> str:
    return f"{base}/auth/google/callback"


def google_start(base: str) -> str:
    """The Google sign-in page address, with a one-time state against forged callbacks."""
    now = time.time()
    for key in [k for k, t in _states.items() if now - t > STATE_SECONDS]:
        _states.pop(key, None)
    state = secrets.token_urlsafe(24)
    _states[state] = now
    query = {
        "client_id": os.getenv("GOOGLE_CLIENT_ID", "").strip(),
        "redirect_uri": google_redirect_uri(base),
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "prompt": "select_account",
    }
    return f"{GOOGLE_AUTH}?{urllib.parse.urlencode(query)}"


def take_state(state: str) -> bool:
    started = _states.pop(state, None)
    return started is not None and time.time() - started < STATE_SECONDS


async def google_profile(code: str, base: str, http: httpx.AsyncClient | None = None) -> dict:
    """Swaps the code from Google for the user's id, email and name."""
    own = http is None
    http = http or httpx.AsyncClient(timeout=15)
    try:
        token = await http.post(GOOGLE_TOKEN, data={
            "code": code,
            "client_id": os.getenv("GOOGLE_CLIENT_ID", "").strip(),
            "client_secret": os.getenv("GOOGLE_CLIENT_SECRET", "").strip(),
            "redirect_uri": google_redirect_uri(base),
            "grant_type": "authorization_code",
        })
        token.raise_for_status()
        info = await http.get(GOOGLE_USERINFO, headers={"Authorization": f"Bearer {token.json()['access_token']}"})
        info.raise_for_status()
        return info.json()
    finally:
        if own:
            await http.aclose()
