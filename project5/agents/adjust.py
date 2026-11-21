"""Fit the plan around the user's own calendar.

When a synced calendar shows the user busy during a planned session, the
session moves to the best free time in the next week: a free slot (or the
free part of one) that does not clash, preferring the days and times the
user really follows through on (agents/habits.py).
"""

from __future__ import annotations

import dataclasses
import datetime as dt

from project5.agents.calendar import Busy, clashes
from project5.agents.habits import Event, follow_through
from project5.agents.planner import MIN_SESSION_MINUTES, open_slots, to_minutes
from project5.models import Profile, Session

LOOK_AHEAD_DAYS = 7


@dataclasses.dataclass
class Change:
    session_id: str
    title: str
    before: str  # "2026-11-24 19:00"
    after: str  # "" when no free time was left (the session was skipped)


def best_option(options: list[tuple[str, str, int]], events: list[Event], minutes: int):
    """Among the first few days with room, the time with the best follow-through."""
    roomy = [o for o in options if o[2] >= min(minutes, 2 * MIN_SESSION_MINUTES)] or options
    if not roomy:
        return None
    first_days = sorted({o[0] for o in roomy})[:3]
    near = [o for o in roomy if o[0] in first_days]

    def score(option):
        date, start, _ = option
        weekday = dt.date.fromisoformat(date).weekday()
        return (-follow_through(events, weekday, to_minutes(start) // 60), date, start)

    return min(near, key=score)


def fit_around_busy(profile: Profile, sessions: list[Session], busy: Busy, today: dt.date,
                    events: list[Event] | None = None) -> list[Change]:
    """Move every planned session from today on that clashes with a busy time."""
    changes = []
    for session in sorted(sessions, key=lambda s: (s.date, s.start)):
        if session.status != "planned" or session.date < today.isoformat():
            continue
        if not clashes(session.date, to_minutes(session.start), session.minutes, busy):
            continue
        before = f"{session.date} {session.start}"
        options = open_slots(profile, sessions, dt.date.fromisoformat(session.date), LOOK_AHEAD_DAYS,
                             session.id, busy)
        choice = best_option(options, events or [], session.minutes)
        if choice is None:
            session.status = "skipped"
            session.reminder = False
            changes.append(Change(session.id, session.title, before, ""))
            continue
        date, start, available = choice
        session.date, session.start, session.minutes = date, start, min(session.minutes, available)
        changes.append(Change(session.id, session.title, before, f"{date} {start}"))
    sessions.sort(key=lambda s: (s.date, s.start))
    return changes
