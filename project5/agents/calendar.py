"""Google Calendar: a one-session link, the live Hobby Lifestyle calendar, and busy times.

No Google account or API key is needed:
- the one-session link opens Google Calendar with the event filled in;
- the "Hobby Lifestyle" calendar is a live feed the user subscribes to once
  (by URL); the app rewrites it whenever the plan changes;
- the user's own calendar is read through its secret iCal address, so
  sessions stay out of busy times.
Session times are written without a time zone, so they land at the same
clock time in whatever zone the calendar uses.
"""

from __future__ import annotations

import contextlib
import datetime as dt
import re
from urllib.parse import urlencode

from project5 import store
from project5.rules import data_dir


def _stamp(date: str, start: str, minutes: int) -> tuple[str, str]:
    begin = dt.datetime.fromisoformat(f"{date}T{start}")
    end = begin + dt.timedelta(minutes=minutes)
    return begin.strftime("%Y%m%dT%H%M%S"), end.strftime("%Y%m%dT%H%M%S")


def google_link(title: str, details: str, date: str, start: str, minutes: int) -> str:
    begin, end = _stamp(date, start, minutes)
    query = urlencode({"action": "TEMPLATE", "text": title, "dates": f"{begin}/{end}", "details": details})
    return f"https://calendar.google.com/calendar/render?{query}"


def _escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")


def _fold(line: str) -> list[str]:
    """iCalendar lines are at most 75 bytes; longer ones continue after a space."""
    out, current = [], ""
    for char in line:
        if len((current + char).encode()) > 74:
            out.append(current)
            current = " " + char
        else:
            current += char
    out.append(current)
    return out


def plan_ics(events: list[dict], calendar_name: str, now: dt.datetime | None = None, live: bool = False) -> str:
    """events: dicts with id, title, details, date, start, minutes, reminder.

    live=True marks it as a subscribed feed: calendar apps are asked to
    fetch it again every hour (Google decides its own pace, often slower)."""
    stamp = (now or dt.datetime.now(dt.UTC)).strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Hobby Lifestyle//Plan//EN",
        "CALSCALE:GREGORIAN",
        f"X-WR-CALNAME:{_escape(calendar_name)}",
    ]
    if live:
        lines += ["METHOD:PUBLISH", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"]
    for event in events:
        begin, end = _stamp(event["date"], event["start"], event["minutes"])
        lines += [
            "BEGIN:VEVENT",
            f"UID:{event.get('uid') or event['id'] + '-' + event['date']}@hobby-lifestyle",
            f"DTSTAMP:{stamp}",
            f"DTSTART:{begin}",
            f"DTEND:{end}",
            f"SUMMARY:{_escape(event['title'])}",
            f"DESCRIPTION:{_escape(event['details'])}",
        ]
        if event.get("reminder"):
            lines += ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Reminder", "TRIGGER:-PT15M", "END:VALARM"]
        lines.append("END:VEVENT")
    lines.append("END:VCALENDAR")
    return "\r\n".join(part for line in lines for part in _fold(line)) + "\r\n"


# ---------- the live "Hobby Lifestyle" calendar (subscribe once) ----------
#
# Instead of downloading a file again after every change, the user adds one
# calendar by URL (Google Calendar > Other calendars > From URL). The app
# rewrites that feed whenever the plan changes, and calendar apps fetch it
# again on their own, so the calendar keeps itself up to date.

TOKEN = re.compile(r"^[A-Za-z0-9_-]{16,64}$")


def feed_path(token: str):
    if not TOKEN.match(token or ""):
        raise ValueError("bad feed token")
    folder = data_dir() / "feeds"
    folder.mkdir(parents=True, exist_ok=True)
    return folder / f"{token}.ics"


def write_feed(token: str, ics: str) -> None:
    """Saves the live calendar in the database, so it survives a new server."""
    feed_path(token)  # checks the token
    store.set_meta(f"feed:{token}", ics)


def remove_feed(token: str) -> None:
    """Deletes a feed, so its address stops working."""
    with contextlib.suppress(ValueError):  # not a valid token: nothing to remove
        store.delete_meta(f"feed:{token}")
        feed_path(token).unlink(missing_ok=True)


def read_feed(token: str) -> str | None:
    try:
        feed_path(token)
    except ValueError:
        return None
    ics = store.get_meta(f"feed:{token}")
    if ics is not None:
        return ics
    try:
        return feed_path(token).read_text()  # written before feeds moved into the database
    except OSError:
        return None


def subscribe_links(feed_url: str) -> dict[str, str]:
    """Links that add the feed as a calendar (Google and Apple/Outlook)."""
    webcal = re.sub(r"^https?://", "webcal://", feed_url)
    return {
        "google": "https://calendar.google.com/calendar/render?" + urlencode({"cid": webcal}),
        "webcal": webcal,
    }


# ---------- reading the user's own calendar (busy times) ----------
#
# The user pastes the "Secret address in iCal format" from Google Calendar
# settings. It is read-only: the app learns when they are busy and keeps
# sessions out of those times. No Google sign-in or API key is needed.

Busy = dict[str, list[tuple[int, int]]]  # iso date -> [(start minute, end minute)]


def looks_like_ical_url(url: str) -> bool:
    url = url.strip()
    return url.startswith(("https://", "webcal://")) and len(url) < 2000


def busy_from_ics(text: str, start: dt.date, days: int) -> Busy:
    """Busy minutes per day between start and start+days (recurring events included).

    Timed events are read in local wall-clock time. All-day events and
    events marked free (TRANSP:TRANSPARENT) do not block anything.
    """
    import icalendar
    import recurring_ical_events

    calendar = icalendar.Calendar.from_ical(text)
    end = start + dt.timedelta(days=days)
    busy: Busy = {}
    local = dt.datetime.now().astimezone().tzinfo
    for event in recurring_ical_events.of(calendar).between(start, end):
        if str(event.get("TRANSP", "")).upper() == "TRANSPARENT":
            continue
        begin, finish = event.get("DTSTART"), event.get("DTEND")
        if begin is None or not isinstance(begin.dt, dt.datetime):
            continue  # all-day
        first = begin.dt
        last = finish.dt if finish is not None and isinstance(finish.dt, dt.datetime) else first
        if first.tzinfo is not None:
            first, last = first.astimezone(local), last.astimezone(local)
        day = first.date()
        while day <= last.date():
            lo = first.hour * 60 + first.minute if day == first.date() else 0
            hi = last.hour * 60 + last.minute if day == last.date() else 24 * 60
            if hi > lo and start <= day < end:
                busy.setdefault(day.isoformat(), []).append((lo, hi))
            day += dt.timedelta(days=1)
    return {d: sorted(v) for d, v in busy.items()}


MAX_CALENDAR_BYTES = 5_000_000


def public_host(url: str) -> bool:
    """Only calendars on the public internet: the server must never be made to
    fetch its own network (localhost, 10.x, 192.168.x, cloud metadata, ...)."""
    import ipaddress
    import socket
    from urllib.parse import urlparse

    parts = urlparse(url)
    if parts.scheme != "https" or not parts.hostname:
        return False
    try:
        infos = socket.getaddrinfo(parts.hostname, parts.port or 443, proto=socket.IPPROTO_TCP)
    except OSError:
        return False
    for info in infos:
        address = ipaddress.ip_address(info[4][0])
        if not address.is_global:
            return False
    return True


async def fetch_busy(url: str, start: dt.date, days: int = 28) -> Busy:
    import asyncio

    import httpx

    url = re.sub(r"^webcal://", "https://", url.strip())
    if not await asyncio.to_thread(public_host, url):
        raise ValueError("calendar address must be a public https address")
    async with httpx.AsyncClient(timeout=20, follow_redirects=False) as http, http.stream("GET", url) as response:
        response.raise_for_status()
        body = b""
        async for chunk in response.aiter_bytes():
            body += chunk
            if len(body) > MAX_CALENDAR_BYTES:
                raise ValueError("calendar is too large")
    return busy_from_ics(body.decode("utf-8", "replace"), start, days)


def free_part(date: str, start: int, end: int, busy: Busy, least: int) -> tuple[int, int] | None:
    """The longest stretch of [start, end) on `date` that is not busy (at least `least` min)."""
    pieces = [(start, end)]
    for lo, hi in busy.get(date, []):
        cut = []
        for a, b in pieces:
            if hi <= a or lo >= b:
                cut.append((a, b))
                continue
            if lo > a:
                cut.append((a, lo))
            if hi < b:
                cut.append((hi, b))
        pieces = cut
    pieces = [p for p in pieces if p[1] - p[0] >= least]
    return max(pieces, key=lambda p: p[1] - p[0], default=None)


def clashes(date: str, start: int, minutes: int, busy: Busy) -> bool:
    return any(lo < start + minutes and hi > start for lo, hi in busy.get(date, []))
