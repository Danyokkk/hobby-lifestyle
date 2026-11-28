"""The database: accounts, sign-in sessions, saved progress, chat and research.

One SQLite file, DATA_DIR/hobby.db (DATA_DIR defaults to ./data, /data in
Docker), through Python's own sqlite3 module, so there is no database server
to run. Each user's whole progress (profile, goal, plan, streak days, habits,
calendar links) is one JSON document; the few fields the leaderboard needs
are kept beside it as columns.
"""

from __future__ import annotations

import contextlib
import dataclasses
import hashlib
import json
import secrets
import sqlite3
import time
from collections.abc import Iterator

from project5.models import ChatMessage, FreeSlot, Goal, Member, Milestone, Profile, Resource, Session
from project5.rules import data_dir

SESSION_DAYS = 30  # how long "stay signed in" lasts
DEMO_DAYS = 7  # demo accounts are removed after this many days
HANDOFF_SECONDS = 120  # one-time sign-in codes (Google sign-in) expire quickly

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE,
    name TEXT NOT NULL,
    password TEXT NOT NULL DEFAULT '',
    google_sub TEXT UNIQUE,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created REAL NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    board TEXT NOT NULL DEFAULT '{}',
    updated REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS handoffs (
    code_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id TEXT NOT NULL,
    author_id TEXT NOT NULL,
    author TEXT NOT NULL,
    text TEXT NOT NULL,
    created REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_room ON messages(room_id, id);
CREATE TABLE IF NOT EXISTS research (
    key TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    created REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"""


def _path():
    return data_dir() / "hobby.db"


@contextlib.contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """A short-lived connection; commits on success, rolls back on error."""
    db = sqlite3.connect(_path(), timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    db.execute("PRAGMA journal_mode = WAL")
    try:
        db.executescript(SCHEMA)
        yield db
        db.commit()
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


def _hash(token: str) -> str:
    """Tokens are stored hashed, so a copy of the database cannot sign anyone in."""
    return hashlib.sha256(token.encode()).hexdigest()


def new_id() -> str:
    return "u" + secrets.token_hex(6)


# ---------- users ----------

@dataclasses.dataclass
class User:
    id: str
    email: str
    name: str
    password: str
    google_sub: str
    is_demo: bool
    data: dict


def _user(row: sqlite3.Row | None) -> User | None:
    if row is None:
        return None
    try:
        data = json.loads(row["data"])
    except ValueError:
        data = {}
    return User(row["id"], row["email"] or "", row["name"], row["password"], row["google_sub"] or "",
                bool(row["is_demo"]), data if isinstance(data, dict) else {})


def create_user(name: str, email: str = "", password: str = "", google_sub: str = "", is_demo: bool = False,
                data: dict | None = None) -> User:
    now = time.time()
    uid = new_id()
    with connect() as db:
        db.execute(
            "INSERT INTO users (id, email, name, password, google_sub, is_demo, created, data, updated) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (uid, email or None, name, password, google_sub or None, int(is_demo), now, json.dumps(data or {}), now),
        )
    return User(uid, email, name, password, google_sub, is_demo, data or {})


def user_by_id(user_id: str) -> User | None:
    with connect() as db:
        return _user(db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone())


def user_by_email(email: str) -> User | None:
    with connect() as db:
        return _user(db.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone())


def user_by_google(sub: str) -> User | None:
    with connect() as db:
        return _user(db.execute("SELECT * FROM users WHERE google_sub = ?", (sub,)).fetchone())


def link_google(user_id: str, sub: str) -> None:
    with connect() as db:
        db.execute("UPDATE users SET google_sub = ? WHERE id = ?", (sub, user_id))


def claim_demo(user_id: str, email: str, password_hash: str) -> None:
    """Turns a demo account into a real one, keeping its progress."""
    with connect() as db:
        db.execute("UPDATE users SET email = ?, password = ?, is_demo = 0 WHERE id = ?",
                   (email, password_hash, user_id))


def save_progress(user_id: str, data: dict, board: Member) -> None:
    """Saves the user's whole progress and their leaderboard row."""
    with connect() as db:
        db.execute("UPDATE users SET data = ?, board = ?, name = ?, updated = ? WHERE id = ?",
                   (json.dumps(data), json.dumps(dataclasses.asdict(board)), board.name, time.time(), user_id))


def delete_user(user_id: str) -> None:
    """Removes the account, its sessions and its chat messages."""
    with connect() as db:
        db.execute("DELETE FROM messages WHERE author_id = ?", (user_id,))
        db.execute("DELETE FROM users WHERE id = ?", (user_id,))


def remove_old_demos() -> int:
    cutoff = time.time() - DEMO_DAYS * 86400
    with connect() as db:
        old = [r["id"] for r in db.execute("SELECT id FROM users WHERE is_demo = 1 AND created < ?", (cutoff,))]
        for uid in old:
            db.execute("DELETE FROM messages WHERE author_id = ?", (uid,))
            db.execute("DELETE FROM users WHERE id = ?", (uid,))
    return len(old)


def board_members(exclude: str = "") -> list[Member]:
    """Leaderboard rows of real (non-demo) users who finished setting up."""
    known = {f.name for f in dataclasses.fields(Member)}
    out = []
    with connect() as db:
        rows = db.execute("SELECT id, board FROM users WHERE is_demo = 0 AND id != ? AND board != '{}'", (exclude,))
        for row in rows:
            try:
                fields = {k: v for k, v in json.loads(row["board"]).items() if k in known}
                out.append(Member(**fields))
            except (ValueError, TypeError):
                continue
    return out


# ---------- sign-in sessions ----------

def start_session(user_id: str) -> str:
    """A new random sign-in token for the browser; only its hash is stored."""
    token = secrets.token_urlsafe(32)
    with connect() as db:
        db.execute("DELETE FROM sessions WHERE expires < ?", (time.time(),))
        db.execute("INSERT INTO sessions VALUES (?, ?, ?)", (_hash(token), user_id, time.time() + SESSION_DAYS * 86400))
    return token


def session_user(token: str) -> User | None:
    if not token:
        return None
    with connect() as db:
        row = db.execute(
            "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id "
            "WHERE sessions.token_hash = ? AND sessions.expires > ?", (_hash(token), time.time())).fetchone()
        return _user(row)


def end_session(token: str) -> None:
    if token:
        with connect() as db:
            db.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash(token),))


def new_handoff(user_id: str) -> str:
    """A one-time code that turns into a sign-in session (after Google sign-in)."""
    code = secrets.token_urlsafe(24)
    with connect() as db:
        db.execute("DELETE FROM handoffs WHERE expires < ?", (time.time(),))
        db.execute("INSERT INTO handoffs VALUES (?, ?, ?)", (_hash(code), user_id, time.time() + HANDOFF_SECONDS))
    return code


def take_handoff(code: str) -> str:
    """The user id for a one-time code, or ""; the code cannot be used twice."""
    if not code:
        return ""
    with connect() as db:
        row = db.execute("SELECT user_id FROM handoffs WHERE code_hash = ? AND expires > ?",
                         (_hash(code), time.time())).fetchone()
        db.execute("DELETE FROM handoffs WHERE code_hash = ?", (_hash(code),))
    return row["user_id"] if row else ""


# ---------- chat ----------

def seed_messages(messages: list[ChatMessage]) -> None:
    """The sample conversations, written once into an empty database."""
    with connect() as db:
        if db.execute("SELECT value FROM meta WHERE key = 'chat_seeded'").fetchone():
            return
        now = time.time()
        for n, m in enumerate(messages):
            db.execute("INSERT INTO messages (room_id, author_id, author, text, created) VALUES (?, ?, ?, ?, ?)",
                       (m.room_id, m.author_id, m.author, m.text, now - (len(messages) - n) * 3600))
        db.execute("INSERT INTO meta VALUES ('chat_seeded', '1')")


def add_message(room_id: str, author_id: str, author: str, text: str) -> None:
    with connect() as db:
        db.execute("INSERT INTO messages (room_id, author_id, author, text, created) VALUES (?, ?, ?, ?, ?)",
                   (room_id, author_id, author, text, time.time()))


def room_messages(room_id: str, limit: int = 100) -> list[dict]:
    """Newest first."""
    with connect() as db:
        rows = db.execute("SELECT * FROM messages WHERE room_id = ? ORDER BY id DESC LIMIT ?", (room_id, limit))
        return [dict(r) for r in rows]


# ---------- research cache ----------

def cached_research(key: str, max_age_days: int) -> dict | None:
    with connect() as db:
        row = db.execute("SELECT data, created FROM research WHERE key = ?", (key,)).fetchone()
    if row is None or time.time() - row["created"] > max_age_days * 86400:
        return None
    try:
        return json.loads(row["data"])
    except ValueError:
        return None


def save_research(key: str, data: dict) -> None:
    with connect() as db:
        db.execute("INSERT OR REPLACE INTO research VALUES (?, ?, ?)", (key, json.dumps(data), time.time()))


# ---------- progress <-> dataclasses ----------

def to_json(value):
    """Dataclasses (and lists of them) as plain JSON values."""
    if dataclasses.is_dataclass(value):
        return dataclasses.asdict(value)
    if isinstance(value, list):
        return [to_json(v) for v in value]
    return value


def _make(cls, raw):
    known = {f.name for f in dataclasses.fields(cls)}
    return cls(**{k: v for k, v in raw.items() if k in known})


def profile_from(raw: dict) -> Profile:
    raw = dict(raw)
    raw["free_slots"] = [_make(FreeSlot, s) for s in raw.get("free_slots", [])]
    return _make(Profile, raw)


def goal_from(raw: dict) -> Goal:
    return _make(Goal, raw)


def sessions_from(raw: list) -> list[Session]:
    return [_make(Session, s) for s in raw]


def milestones_from(raw: list) -> list[Milestone]:
    return [_make(Milestone, m) for m in raw]


def resources_from(raw: list) -> list[Resource]:
    return [_make(Resource, r) for r in raw]
