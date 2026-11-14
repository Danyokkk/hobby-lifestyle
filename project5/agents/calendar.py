"""Google Calendar: an 'add this session' link and a whole-plan .ics file.

No Google account or API key is needed. The link opens Google Calendar with
the event filled in; the .ics file is imported once (Google Calendar >
Settings > Import) and brings in every planned session with a reminder.
Times are written without a time zone, so they land at the same clock time
in whatever zone the calendar uses.
"""

from __future__ import annotations

import datetime as dt
from urllib.parse import urlencode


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


def plan_ics(events: list[dict], calendar_name: str, now: dt.datetime | None = None) -> str:
    """events: dicts with id, title, details, date, start, minutes, reminder."""
    stamp = (now or dt.datetime.now(dt.timezone.utc)).strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Hobby Lifestyle//Plan//EN",
        "CALSCALE:GREGORIAN",
        f"X-WR-CALNAME:{_escape(calendar_name)}",
    ]
    for event in events:
        begin, end = _stamp(event["date"], event["start"], event["minutes"])
        lines += [
            "BEGIN:VEVENT",
            f"UID:{event['id']}-{event['date']}@hobby-lifestyle",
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
