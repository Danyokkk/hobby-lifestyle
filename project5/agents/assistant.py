"""'Talk to your planner': turns a typed or spoken sentence into a change.

A small rule-based parser, so it runs offline and is easy to test. It never
edits state itself: it returns a Reply describing what to change, and the
Reflex state applies it. A language model can replace `understand` later.
"""

from __future__ import annotations

import dataclasses
import datetime as dt
import re

from project5.agents.planner import open_slots
from project5.models import DAYS, Profile, Session

WEEKDAYS = {name.lower(): i for i, name in enumerate(
    ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
)}
EXAMPLES = (
    "Move tonight's session to tomorrow",
    "Skip today",
    "I finished today's session",
    "Make sessions 30 minutes",
    "What's next?",
)


@dataclasses.dataclass
class Reply:
    """What the planner says back, plus the change to apply (if any)."""

    text: str
    action: str = "none"  # "none" | "move" | "skip" | "done" | "length" | "reminders"
    session_id: str = ""
    date: str = ""
    start: str = ""
    minutes: int = 0
    enabled: bool = True


def describe(session: Session) -> str:
    day = DAYS[dt.date.fromisoformat(session.date).weekday()]
    return f"{session.title} ({day} {session.start}, {session.minutes} min)"


def next_planned(sessions: list[Session], today: dt.date) -> Session | None:
    """The first planned session from today on."""
    upcoming = [s for s in sessions if s.status == "planned" and s.date >= today.isoformat()]
    return min(upcoming, key=lambda s: (s.date, s.start), default=None)


def target_day(text: str, today: dt.date) -> dt.date | None:
    """Read 'tomorrow', 'today' or a weekday name from the sentence."""
    if "tomorrow" in text:
        return today + dt.timedelta(days=1)
    for name, index in WEEKDAYS.items():
        if name in text or re.search(rf"\b{name[:3]}\b", text):
            ahead = (index - today.weekday()) % 7 or 7
            return today + dt.timedelta(days=ahead)
    return None


def understand(text: str, profile: Profile, sessions: list[Session], today: dt.date) -> Reply:
    said = text.lower().strip()
    if not said:
        return Reply("Type or say what you want to change, for example: " + EXAMPLES[0] + ".")

    session = next_planned(sessions, today)

    # "Make sessions 30 minutes" / "shorter sessions"
    length = re.search(r"(\d{2,3})\s*(?:min|minute)", said)
    if length and ("session" in said or "make" in said):
        minutes = int(length.group(1))
        if not 10 <= minutes <= 120:
            return Reply("Pick a length between 10 and 120 minutes.")
        return Reply(
            f"Done. Upcoming sessions are now up to {minutes} minutes, within your free slots.",
            action="length",
            minutes=minutes,
        )

    if "remind" in said or "notification" in said:
        enabled = not any(word in said for word in ("off", "stop", "no ", "disable", "mute"))
        state = "on" if enabled else "off"
        return Reply(f"Reminders are {state} for all upcoming sessions.", action="reminders", enabled=enabled)

    if any(word in said for word in ("what", "next", "today", "plan")) and not any(
        word in said for word in ("move", "skip", "done", "finish", "push", "resched")
    ):
        if session is None:
            return Reply("Nothing planned from today on. Set a new goal to get a fresh plan.")
        return Reply(f"Next up: {describe(session)}. {session.detail}")

    if session is None:
        return Reply("There is no planned session left to change.")

    # "Tonight's session" when nothing is left today: say so instead of
    # quietly changing a session on another day.
    if any(word in said for word in ("tonight", "today", "this evening")) and session.date != today.isoformat():
        return Reply(f"Nothing left today. Next up: {describe(session)}.")

    if any(word in said for word in ("done", "finish", "completed", "did it")):
        return Reply(f"Nice work. Marked {session.title} as done.", action="done", session_id=session.id)

    if "skip" in said or "cancel" in said:
        return Reply(f"Skipped {describe(session)}.", action="skip", session_id=session.id)

    if any(word in said for word in ("move", "push", "resched", "later", "postpone")):
        day = target_day(said, today) or dt.date.fromisoformat(session.date) + dt.timedelta(days=1)
        options = open_slots(profile, sessions, after=day, days=14, skip_id=session.id)
        if not options:
            return Reply("No free slot in the next two weeks. Add one in Profile, then try again.")
        date, start, available = options[0]
        when = dt.date.fromisoformat(date)
        note = "" if when == day else f" {DAYS[day.weekday()]} has no open slot, so"
        return Reply(
            f"Moved.{note} {session.title} is now on {DAYS[when.weekday()]} {when.day} at {start}.",
            action="move",
            session_id=session.id,
            date=date,
            start=start,
            minutes=min(session.minutes, available),
        )

    return Reply("I can move, skip or complete sessions, change their length, and switch reminders. "
                 "Try: " + EXAMPLES[0] + ".")
