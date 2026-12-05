"""The database: accounts, sign-in sessions, saved progress, Google Calendar
links, friends, the research cache, the admin's rules and calendar feeds.

Two backends, the same SQL:
- SQLite (the default): one file, DATA_DIR/hobby.db (DATA_DIR defaults to
  ./data, /data in Docker), through Python's own sqlite3 module.
- Postgres (Supabase or any other) when DATABASE_URL is set. A small
  connection pool is shared by the whole server, the tables are created on
  first use, and "?" placeholders become "%s".

Each user's whole progress (profile, goal, plan, streak days, habits,
calendar links) is one JSON document; the few fields the leaderboard needs
are kept beside it as columns. Google refresh tokens are encrypted
(project5/secret.py).
"""

from __future__ import annotations

import base64
import contextlib
import dataclasses
import functools
import hashlib
import json
import logging
import os
import secrets
import sqlite3
import threading
import time
from collections.abc import Iterator

from project5 import secret
from project5.models import FreeSlot, Goal, Member, Milestone, Profile, Resource, Session
from project5.rules import data_dir

log = logging.getLogger(__name__)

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
CREATE TABLE IF NOT EXISTS oauth_states (
    state_hash TEXT PRIMARY KEY,
    purpose TEXT NOT NULL,
    user_id TEXT NOT NULL DEFAULT '',
    expires REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS google (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    email TEXT NOT NULL DEFAULT '',
    refresh_token TEXT NOT NULL,
    calendar_id TEXT NOT NULL DEFAULT '',
    sync_token TEXT NOT NULL DEFAULT '',
    pushed TEXT NOT NULL DEFAULT '{}',
    connected REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS friends (
    a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL,
    created REAL NOT NULL,
    PRIMARY KEY (a, b)
);
CREATE TABLE IF NOT EXISTS invites (
    code TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created REAL NOT NULL
);
DROP TABLE IF EXISTS messages;
CREATE TABLE IF NOT EXISTS avatars (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    data TEXT NOT NULL,
    updated REAL NOT NULL
);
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


def database_url() -> str:
    """DATABASE_URL, when it points at Postgres; "" means the local SQLite file.

    Forgives the usual paste slips: quotes around it, or the whole "DATABASE_URL=..." line."""
    url = os.getenv("DATABASE_URL", "").strip()
    if url.startswith("DATABASE_URL="):
        url = url.removeprefix("DATABASE_URL=").strip()
    url = url.strip("'\"").strip()
    return url if url.startswith(("postgres://", "postgresql://")) else ""


_announced = False


def _announce(postgres: bool) -> None:
    """Says once, in the server log, which database is in use (never the address itself)."""
    global _announced
    if _announced:
        return
    _announced = True
    if postgres:
        print("Database: Postgres (DATABASE_URL).", flush=True)
    elif os.getenv("DATABASE_URL", "").strip():
        log.warning("DATABASE_URL is set but is not a postgres:// or postgresql:// address, so the app is "
                    "using a local SQLite file instead. In Supabase: Connect -> Session pooler -> URI.")
    elif os.getenv("RENDER"):
        log.warning("DATABASE_URL is not set: accounts are kept in a local file that is wiped on every "
                    "restart and deploy. Add DATABASE_URL under Render -> Environment.")
    else:
        print(f"Database: SQLite file {_path()}.", flush=True)


# ---------- Postgres ----------

PG_SCHEMA = SCHEMA.replace(" REAL", " DOUBLE PRECISION")  # REAL is 4 bytes in Postgres: too small for times
_pool = None
_pool_url = ""
_pool_lock = threading.Lock()


@functools.lru_cache(maxsize=512)
def _pg_sql(sql: str) -> str:
    return sql.replace("%", "%%").replace("?", "%s")


class _Row(dict):
    """A row read by name or by position, like sqlite3.Row."""

    __slots__ = ("_values",)

    def __init__(self, names, values):
        super().__init__(zip(names, values, strict=True))
        self._values = values

    def __getitem__(self, key):
        return self._values[key] if isinstance(key, int) else super().__getitem__(key)


def _rows(cursor):
    names = [column.name for column in cursor.description or ()]
    return lambda values: _Row(names, values)


class _Postgres:
    """Gives a Postgres connection the small part of sqlite3's API this module uses."""

    def __init__(self, conn):
        self.conn = conn

    def execute(self, sql: str, params=()):
        return self.conn.execute(_pg_sql(sql), tuple(params))


def _postgres_pool(url: str):
    global _pool, _pool_url
    with _pool_lock:
        if _pool is None or _pool_url != url:
            from psycopg_pool import ConnectionPool

            if _pool is not None:
                _pool.close()
            # prepare_threshold=None: Supabase's pooler (PgBouncer) cannot keep prepared statements.
            _pool = ConnectionPool(url, min_size=1, max_size=int(os.getenv("DATABASE_POOL_SIZE", "5")),
                                   kwargs={"row_factory": _rows, "prepare_threshold": None},
                                   open=True, name="hobby-lifestyle")
            _pool_url = url
            with _pool.connection() as conn:
                conn.execute(PG_SCHEMA)
            if not os.getenv("APP_SECRET", "").strip():
                log.warning("DATABASE_URL is set but APP_SECRET is not: Google tokens are encrypted with "
                            "DATA_DIR/secret.key, which a fresh server will not have.")
        return _pool


def reset_pool() -> None:
    """Closes the Postgres pool (tests, or after DATABASE_URL changes)."""
    global _pool, _pool_url
    with _pool_lock:
        if _pool is not None:
            _pool.close()
        _pool, _pool_url = None, ""


@contextlib.contextmanager
def connect() -> Iterator[sqlite3.Connection]:
    """A short-lived connection; commits on success, rolls back on error."""
    url = database_url()
    _announce(bool(url))
    if url:
        with _postgres_pool(url).connection() as conn:  # commits, or rolls back on an exception
            yield _Postgres(conn)
        return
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
    """Removes the account with its sessions, Google link, friends and invites."""
    with connect() as db:
        db.execute("DELETE FROM users WHERE id = ?", (user_id,))


def remove_old_demos() -> int:
    cutoff = time.time() - DEMO_DAYS * 86400
    with connect() as db:
        old = [r["id"] for r in db.execute("SELECT id FROM users WHERE is_demo = 1 AND created < ?", (cutoff,))]
        for uid in old:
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
                if fields.get("hobby"):  # no hobby chosen yet: not set up, so not listed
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


# ---------- OAuth states (Google sign-in and calendar connect) ----------

def new_oauth_state(purpose: str, user_id: str = "", seconds: int = 600) -> str:
    """A one-time value sent to Google and checked when the user comes back.

    Kept in the database (not in memory) so it works with several server workers."""
    state = secrets.token_urlsafe(24)
    with connect() as db:
        db.execute("DELETE FROM oauth_states WHERE expires < ?", (time.time(),))
        db.execute("INSERT INTO oauth_states VALUES (?, ?, ?, ?)",
                   (_hash(state), purpose, user_id, time.time() + seconds))
    return state


def take_oauth_state(state: str) -> tuple[str, str] | None:
    """(purpose, user_id) for a state from new_oauth_state, once; None if unknown or expired."""
    if not state:
        return None
    with connect() as db:
        row = db.execute("SELECT purpose, user_id FROM oauth_states WHERE state_hash = ? AND expires > ?",
                         (_hash(state), time.time())).fetchone()
        db.execute("DELETE FROM oauth_states WHERE state_hash = ?", (_hash(state),))
    return (row["purpose"], row["user_id"]) if row else None


# ---------- Google Calendar link ----------

@dataclasses.dataclass
class GoogleLink:
    user_id: str
    email: str
    refresh_token: str  # decrypted
    calendar_id: str
    sync_token: str
    pushed: dict  # session id -> {"event": event id, "hash": content hash, "date": iso}


def save_google(user_id: str, email: str, refresh_token: str) -> None:
    """Connects (or reconnects) Google Calendar; keeps the calendar it already made."""
    sealed = secret.seal(refresh_token)
    with connect() as db:
        db.execute(
            "INSERT INTO google (user_id, email, refresh_token, connected) VALUES (?, ?, ?, ?) "
            "ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, refresh_token = excluded.refresh_token, "
            "connected = excluded.connected",
            (user_id, email, sealed, time.time()))


def google_link(user_id: str) -> GoogleLink | None:
    with connect() as db:
        row = db.execute("SELECT * FROM google WHERE user_id = ?", (user_id,)).fetchone()
    if row is None:
        return None
    token = secret.unseal(row["refresh_token"])
    if not token:  # the encryption key changed: the link has to be made again
        return None
    try:
        pushed = json.loads(row["pushed"])
    except ValueError:
        pushed = {}
    return GoogleLink(row["user_id"], row["email"], token, row["calendar_id"], row["sync_token"],
                      pushed if isinstance(pushed, dict) else {})


def save_avatar_photo(user_id: str, jpeg: bytes) -> str:
    """Keeps someone's uploaded photo (a small JPEG) and returns the address it is served from."""
    stamp = time.time()
    with connect() as db:
        db.execute("INSERT INTO avatars (user_id, data, updated) VALUES (?, ?, ?) "
                   "ON CONFLICT (user_id) DO UPDATE SET data = excluded.data, updated = excluded.updated",
                   (user_id, base64.b64encode(jpeg).decode("ascii"), stamp))
    return f"/avatar/{user_id}.jpg?v={int(stamp)}"


def avatar_photo(user_id: str) -> bytes | None:
    with connect() as db:
        row = db.execute("SELECT data FROM avatars WHERE user_id = ?", (user_id,)).fetchone()
    return base64.b64decode(row["data"]) if row else None


def update_google(user_id: str, *, calendar_id: str | None = None, sync_token: str | None = None,
                  pushed: dict | None = None) -> None:
    sets, values = [], []
    for column, value in (("calendar_id", calendar_id), ("sync_token", sync_token)):
        if value is not None:
            sets.append(f"{column} = ?")
            values.append(value)
    if pushed is not None:
        sets.append("pushed = ?")
        values.append(json.dumps(pushed))
    if sets:
        with connect() as db:
            db.execute(f"UPDATE google SET {', '.join(sets)} WHERE user_id = ?", (*values, user_id))


def remove_google(user_id: str) -> None:
    with connect() as db:
        db.execute("DELETE FROM google WHERE user_id = ?", (user_id,))


def set_data_field(user_id: str, key: str, value) -> None:
    """Changes one top-level field of a user's saved progress (e.g. the Google photo)."""
    with connect() as db:
        row = db.execute("SELECT data FROM users WHERE id = ?", (user_id,)).fetchone()
        if row is None:
            return
        try:
            data = json.loads(row["data"])
        except ValueError:
            data = {}
        data[key] = value
        db.execute("UPDATE users SET data = ? WHERE id = ?", (json.dumps(data), user_id))


# ---------- friends and invites ----------

def friend_rows(user_id: str) -> list[dict]:
    """Every friendship and request this user is part of: {"other", "status", "incoming"}."""
    with connect() as db:
        rows = db.execute("SELECT a, b, status FROM friends WHERE a = ? OR b = ?", (user_id, user_id)).fetchall()
    return [{"other": r["b"] if r["a"] == user_id else r["a"], "status": r["status"],
             "incoming": r["b"] == user_id} for r in rows]


def request_friend(user_id: str, other: str) -> str:
    """Sends a request; if the other person already asked, it becomes a friendship.

    Returns the new status: "pending", "accepted", or "" when not possible."""
    if not other or other == user_id:
        return ""
    with connect() as db:
        if db.execute("SELECT 1 FROM users WHERE id = ? AND is_demo = 0", (other,)).fetchone() is None:
            return ""
        theirs = db.execute("SELECT status FROM friends WHERE a = ? AND b = ?", (other, user_id)).fetchone()
        if theirs is not None:
            db.execute("UPDATE friends SET status = 'accepted' WHERE a = ? AND b = ?", (other, user_id))
            return "accepted"
        db.execute("INSERT INTO friends VALUES (?, ?, 'pending', ?) ON CONFLICT (a, b) DO NOTHING",
                   (user_id, other, time.time()))
        row = db.execute("SELECT status FROM friends WHERE a = ? AND b = ?", (user_id, other)).fetchone()
    return row["status"]


def accept_friend(user_id: str, other: str) -> bool:
    with connect() as db:
        cursor = db.execute("UPDATE friends SET status = 'accepted' WHERE a = ? AND b = ?", (other, user_id))
    return cursor.rowcount > 0


def remove_friend(user_id: str, other: str) -> None:
    """Unfriends, declines a request or takes back one you sent."""
    with connect() as db:
        db.execute("DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)", (user_id, other, other, user_id))


def make_friends(user_id: str, other: str) -> bool:
    """Both people agreed (an invite link): straight to friends."""
    if not other or other == user_id:
        return False
    with connect() as db:
        db.execute("DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)", (user_id, other, other, user_id))
        db.execute("INSERT INTO friends VALUES (?, ?, 'accepted', ?)", (other, user_id, time.time()))
    return True


def invite_code(user_id: str) -> str:
    """This user's invite code (made once, reused); anyone who opens the link becomes a friend."""
    with connect() as db:
        row = db.execute("SELECT code FROM invites WHERE user_id = ?", (user_id,)).fetchone()
        if row is not None:
            return row["code"]
        code = secrets.token_urlsafe(9)
        db.execute("INSERT INTO invites VALUES (?, ?, ?)", (code, user_id, time.time()))
    return code


def invite_owner(code: str) -> User | None:
    with connect() as db:
        row = db.execute("SELECT users.* FROM invites JOIN users ON users.id = invites.user_id "
                         "WHERE invites.code = ? AND users.is_demo = 0", (code,)).fetchone()
    return _user(row)


def users_by_ids(ids: list[str]) -> list[User]:
    if not ids:
        return []
    marks = ",".join("?" * len(ids))
    with connect() as db:
        return [u for u in (_user(r) for r in db.execute(f"SELECT * FROM users WHERE id IN ({marks})", ids)) if u]


def board_row_of(user_id: str) -> Member | None:
    """One person's public row (name, hobbies, level, points), as on the leaderboard."""
    known = {f.name for f in dataclasses.fields(Member)}
    with connect() as db:
        row = db.execute("SELECT board FROM users WHERE id = ?", (user_id,)).fetchone()
    try:
        return Member(**{k: v for k, v in json.loads(row["board"]).items() if k in known}) if row else None
    except (ValueError, TypeError):
        return None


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
        db.execute("INSERT INTO research VALUES (?, ?, ?) "
                   "ON CONFLICT (key) DO UPDATE SET data = excluded.data, created = excluded.created",
                   (key, json.dumps(data), time.time()))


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


# ---------- small shared values: the admin's rules, calendar feeds ----------

def get_meta(key: str) -> str | None:
    with connect() as db:
        row = db.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else None


def set_meta(key: str, value: str) -> None:
    with connect() as db:
        db.execute("INSERT INTO meta VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
                   (key, value))


def delete_meta(key: str) -> None:
    with connect() as db:
        db.execute("DELETE FROM meta WHERE key = ?", (key,))
