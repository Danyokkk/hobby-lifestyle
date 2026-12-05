"""Google Calendar sync, both ways, through the Calendar API.

After the user signs in with Google (or presses "Connect Google Calendar")
the app holds a refresh token for two narrow scopes (auth.CALENDAR_SCOPES):

- calendar.app.created: the app makes one calendar of its own, "Hobby
  Lifestyle", and creates, changes and deletes events only there;
- calendar.freebusy: when the user is busy in their main calendar (not what
  the events are), so sessions move out of the way.

One sync round (AppState.sync_google) is: pull what changed in Google since
the last round (a sync token makes this cheap), apply it to the plan, then
push the plan's changes back. Each event carries its session id in a private
extended property, so moving, deleting or adding an event in Google Calendar
moves, skips or adds the session in the app; anything changed in the app
shows up in Google within seconds. Nothing here touches Reflex: the state
calls these functions and the tests drive them with a fake Google.
"""

from __future__ import annotations

import dataclasses
import datetime as dt
import hashlib
import json
import time
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

import httpx

from project5 import auth
from project5.agents.calendar import Busy
from project5.models import Session

API = "https://www.googleapis.com/calendar/v3"
CALENDAR_NAME = "Hobby Lifestyle"
PUSH_DAYS_BACK = 7  # sessions older than this are history: left as they are in Google
DONE_COLOR = "10"  # basil green in Google Calendar

_access: dict[str, tuple[str, float]] = {}  # user id -> (access token, expiry), per server process


class CalendarError(Exception):
    """Google answered with an error the next round may not have.

    `reason` is Google's own short code when it sent one (e.g. "accessNotConfigured": the Calendar API
    is not switched on for the app), so the screen can say what to do."""

    def __init__(self, message: str, reason: str = ""):
        super().__init__(message)
        self.reason = reason


class Revoked(CalendarError):
    """The user removed the app's access in their Google account: connect again."""


def zone(name: str) -> ZoneInfo:
    try:
        return ZoneInfo(name or "UTC")
    except (ZoneInfoNotFoundError, ValueError):
        return ZoneInfo("UTC")


# ---------- talking to Google ----------

async def access_token(user_id: str, refresh_token: str, http: httpx.AsyncClient) -> str:
    cached = _access.get(user_id)
    if cached and cached[1] > time.time() + 60:
        return cached[0]
    try:
        token, seconds = await auth.refresh_access(refresh_token, http)
    except httpx.HTTPStatusError as error:
        if error.response.status_code in (400, 401):  # invalid_grant: access was removed
            raise Revoked("Google access was removed") from error
        raise CalendarError(f"token refresh failed ({error.response.status_code})") from error
    _access[user_id] = (token, time.time() + seconds)
    return token


def forget_token(user_id: str) -> None:
    _access.pop(user_id, None)


async def _call(http: httpx.AsyncClient, token: str, method: str, path: str, **kwargs) -> httpx.Response:
    response = await http.request(method, f"{API}{path}", headers={"Authorization": f"Bearer {token}"}, **kwargs)
    if response.status_code == 401:
        raise Revoked("Google rejected the access token")
    return response


def _fail(response: httpx.Response, what: str) -> CalendarError:
    reason = ""
    try:
        error = response.json().get("error", {})
        found = error.get("errors") or [{}]
        reason = str(found[0].get("reason") or error.get("status") or "")[:60]
    except (ValueError, AttributeError, IndexError, TypeError):
        pass
    detail = f" ({reason})" if reason else ""
    return CalendarError(f"{what}: Google answered {response.status_code}{detail}", reason)


async def ensure_calendar(http: httpx.AsyncClient, token: str, calendar_id: str, tz: str) -> tuple[str, bool]:
    """The app's own calendar: (id, made_now). Made again if the user deleted it."""
    if calendar_id:
        response = await _call(http, token, "GET", f"/calendars/{calendar_id}")
        if response.status_code == 200:
            return calendar_id, False
        if response.status_code not in (403, 404, 410):
            raise _fail(response, "reading the calendar")
    response = await _call(http, token, "POST", "/calendars", json={
        "summary": CALENDAR_NAME,
        "description": "Practice sessions from Hobby Lifestyle. Move or delete events here and the app follows.",
        "timeZone": tz or "UTC",
    })
    if response.status_code != 200:
        raise _fail(response, "making the Hobby Lifestyle calendar")
    return response.json()["id"], True


async def delete_calendar(http: httpx.AsyncClient, token: str, calendar_id: str) -> None:
    if calendar_id:
        await _call(http, token, "DELETE", f"/calendars/{calendar_id}")


# ---------- app -> Google ----------

def event_id(user_id: str, session_id: str) -> str:
    """A stable Google event id for a session (Google allows a-v and 0-9)."""
    return "hl" + hashlib.sha256(f"{user_id}:{session_id}".encode()).hexdigest()[:30]


def event_body(session: Session, title: str, details: str, tz: str, done_label: str) -> dict:
    begin = dt.datetime.fromisoformat(f"{session.date}T{session.start}")
    end = begin + dt.timedelta(minutes=session.minutes)
    done = session.status == "done"
    body = {
        "summary": f"{done_label}: {title}" if done else title,
        "description": details,
        "start": {"dateTime": begin.isoformat(timespec="seconds"), "timeZone": tz},
        "end": {"dateTime": end.isoformat(timespec="seconds"), "timeZone": tz},
        "status": "confirmed",
        "reminders": {"useDefault": False, "overrides": (
            [{"method": "popup", "minutes": 15}] if session.reminder and not done else [])},
        "extendedProperties": {"private": {"hl_session": session.id}},
        "source": {"title": "Hobby Lifestyle", "url": auth.public_url()} if auth.public_url().startswith("https")
        else None,
    }
    if done:
        body["colorId"] = DONE_COLOR
    return {k: v for k, v in body.items() if v is not None}


def body_hash(body: dict) -> str:
    return hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()[:16]


@dataclasses.dataclass
class Wanted:
    """One event the plan wants in Google: its body and the session's date."""

    body: dict
    date: str
    event: str  # Google event id


async def push(http: httpx.AsyncClient, token: str, calendar_id: str, wanted: dict[str, Wanted], pushed: dict,
               since: str) -> tuple[dict, int]:
    """Creates, updates and deletes events so Google matches `wanted`.

    `pushed` remembers what was sent last time (session id -> event, hash,
    date), so unchanged sessions cost no request. Returns the new memory and
    how many requests changed something."""
    pushed = dict(pushed)
    changed = 0
    base = f"/calendars/{calendar_id}/events"
    for sid, item in wanted.items():
        digest = body_hash(item.body)
        if pushed.get(sid, {}).get("hash") == digest:
            continue
        response = await _call(http, token, "PUT", f"{base}/{item.event}", json=item.body)
        if response.status_code == 404:  # never made yet: create it with our own id
            response = await _call(http, token, "POST", base, json={**item.body, "id": item.event})
        if response.status_code not in (200, 409):
            raise _fail(response, "saving an event")
        pushed[sid] = {"event": item.event, "hash": digest, "date": item.date}
        changed += 1
    for sid in [s for s in pushed if s not in wanted]:
        entry = pushed.pop(sid)
        if entry.get("date", "") < since:
            continue  # history: the event stays in Google as it is
        response = await _call(http, token, "DELETE", f"{base}/{entry['event']}")
        if response.status_code not in (200, 204, 404, 410):
            pushed[sid] = entry
            raise _fail(response, "deleting an event")
        changed += 1
    return pushed, changed


# ---------- Google -> app ----------

@dataclasses.dataclass
class Change:
    """One event that changed in Google since the last pull."""

    event: str
    session: str  # our session id, "" for an event the user made in Google
    cancelled: bool
    summary: str = ""
    description: str = ""
    date: str = ""  # local date and time in the user's time zone ("" for all-day events)
    start: str = ""
    minutes: int = 0


def _local(when: dict, tz: ZoneInfo) -> dt.datetime | None:
    if "dateTime" not in when:
        return None  # all-day
    moment = dt.datetime.fromisoformat(when["dateTime"].replace("Z", "+00:00"))
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=zone(when.get("timeZone", "")))
    return moment.astimezone(tz).replace(tzinfo=None)


def to_change(event: dict, tz: ZoneInfo) -> Change:
    session = event.get("extendedProperties", {}).get("private", {}).get("hl_session", "")
    if event.get("status") == "cancelled":
        return Change(event["id"], session, True)
    begin, end = _local(event.get("start", {}), tz), _local(event.get("end", {}), tz)
    change = Change(event["id"], session, False, event.get("summary", ""), event.get("description", ""))
    if begin is not None and end is not None and end > begin:
        change.date, change.start = begin.date().isoformat(), begin.strftime("%H:%M")
        change.minutes = max(5, min(600, round((end - begin).total_seconds() / 60)))
    return change


async def pull(http: httpx.AsyncClient, token: str, calendar_id: str, sync_token: str,
               tz: str) -> tuple[list[Change], str]:
    """Events changed since sync_token (all of them the first time), and the next token."""
    changes: list[Change] = []
    params: dict = {"maxResults": 250, "showDeleted": "true", "singleEvents": "true"}
    if sync_token:
        params["syncToken"] = sync_token  # the app's own calendar is small: the first read takes everything
    local = zone(tz)
    while True:
        response = await _call(http, token, "GET", f"/calendars/{calendar_id}/events", params=params)
        if response.status_code == 410 and sync_token:  # the token is too old: read everything again
            return await pull(http, token, calendar_id, "", tz)
        if response.status_code != 200:
            raise _fail(response, "reading events")
        body = response.json()
        changes += [to_change(item, local) for item in body.get("items", [])]
        if body.get("nextPageToken"):
            params = {**params, "pageToken": body["nextPageToken"]}
            continue
        return changes, body.get("nextSyncToken", sync_token)


def strip_done(summary: str, done_label: str) -> str:
    prefix = f"{done_label}: "
    return summary[len(prefix):] if summary.startswith(prefix) else summary


def apply_changes(sessions: list[Session], changes: list[Change], pushed: dict, *, shown_title, done_label: str,
                  week_of) -> tuple[list[str], dict]:
    """Applies Google's changes to the sessions (in place).

    shown_title(session) is the title as the app shows it (translated), so a
    title is only taken over when the user really renamed the event.
    week_of(date) gives the plan week for a new session. Returns one short
    note per change ("moved", "removed", "added") and the updated memory."""
    by_id = {s.id: s for s in sessions}
    by_event = {entry["event"]: sid for sid, entry in pushed.items()}
    pushed = dict(pushed)
    notes: list[str] = []
    for change in changes:
        sid = change.session or by_event.get(change.event, "")
        session = by_id.get(sid)
        if change.cancelled:
            # Only a planned session follows the deletion. A skipped one had its event removed by the app
            # itself, and a finished one stays in the history.
            if session is not None and session.status == "planned":
                sessions.remove(session)
                by_id.pop(sid, None)
                pushed.pop(sid, None)
                notes.append("removed")
            continue
        if not change.date:
            continue  # turned into an all-day event: nothing to place
        if session is None:
            if change.session:
                continue  # a session the plan no longer has (an old goal)
            session = Session(f"g{change.event[:12]}", week_of(change.date), change.date, change.start, change.minutes,
                              change.summary.strip()[:80] or "Practice", change.description.strip()[:300], "")
            sessions.append(session)
            by_id[session.id] = session
            pushed[session.id] = {"event": change.event, "hash": "", "date": change.date}
            notes.append("added")
            continue
        moved = (session.date, session.start, session.minutes) != (change.date, change.start, change.minutes)
        if moved:
            session.date, session.start, session.minutes = change.date, change.start, change.minutes
            if session.status == "skipped":
                session.status = "planned"
            notes.append("moved")
        title = strip_done(change.summary, done_label).strip()
        if title and title != shown_title(session):
            session.title, session.template = title[:80], ""
            notes.append("renamed")
    sessions.sort(key=lambda s: (s.date, s.start))
    return notes, pushed


# ---------- busy times from the main calendar ----------

async def busy(http: httpx.AsyncClient, token: str, start: dt.date, days: int, tz: str) -> Busy:
    """Busy minutes per day in the user's main calendar (free/busy only, never event details)."""
    local = zone(tz)
    begin = dt.datetime.combine(start, dt.time(), local)
    response = await _call(http, token, "POST", "/freeBusy", json={
        "timeMin": begin.isoformat(),
        "timeMax": (begin + dt.timedelta(days=days)).isoformat(),
        "timeZone": tz or "UTC",
        "items": [{"id": "primary"}],
    })
    if response.status_code != 200:
        raise _fail(response, "reading busy times")
    out: Busy = {}
    end_day = start + dt.timedelta(days=days)
    for block in response.json().get("calendars", {}).get("primary", {}).get("busy", []):
        first = _local({"dateTime": block["start"]}, local)
        last = _local({"dateTime": block["end"]}, local)
        if first is None or last is None:
            continue
        day = first.date()
        while day <= last.date():
            lo = first.hour * 60 + first.minute if day == first.date() else 0
            hi = last.hour * 60 + last.minute if day == last.date() else 24 * 60
            if hi > lo and start <= day < end_day:
                out.setdefault(day.isoformat(), []).append((lo, hi))
            day += dt.timedelta(days=1)
    return {d: sorted(v) for d, v in out.items()}
