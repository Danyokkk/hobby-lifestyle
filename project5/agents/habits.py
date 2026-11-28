"""What the app learns from how the user actually practises.

Every Done, Skip, Move and daily practice is logged (weekday, hour, length).
From that log the app works out, with plain counting:

- which days and times of day the user really follows through on,
- which days they tend to skip, and their usual session length,
- when in the day they usually keep their streak.

The Hobby Assistant gets these findings (plus notes it saved itself, such
as "prefers short morning sessions") with every question, and the app uses
the same numbers to pick better times when it moves sessions. Nothing here
trains a model: it is the user's own history, saved with their account, and
they can see and clear it on the Profile page.
"""

from __future__ import annotations

import dataclasses
import json
from collections import Counter

from project5.models import DAYS

MAX_EVENTS = 400
MAX_NOTES = 20
PARTS = (("morning", 5, 12), ("afternoon", 12, 17), ("evening", 17, 24), ("night", 0, 5))


@dataclasses.dataclass
class Event:
    kind: str  # "done" | "skip" | "move" | "practice"
    weekday: int  # 0 = Monday
    hour: int  # local hour of the planned time (or of the tap, for practice)
    minutes: int = 0


def part_of_day(hour: int) -> str:
    for name, lo, hi in PARTS:
        if lo <= hour < hi:
            return name
    return "night"


def load(text: str) -> tuple[list[Event], list[str]]:
    try:
        data = json.loads(text or "{}")
        events = [Event(**e) for e in data.get("events", [])][-MAX_EVENTS:]
        notes = [str(n)[:200] for n in data.get("notes", [])][-MAX_NOTES:]
        return events, notes
    except (ValueError, TypeError, AttributeError):
        return [], []


def dump(events: list[Event], notes: list[str]) -> str:
    return json.dumps({"events": [dataclasses.asdict(e) for e in events[-MAX_EVENTS:]],
                       "notes": notes[-MAX_NOTES:]}, separators=(",", ":"))


def follow_through(events: list[Event], weekday: int, hour: int) -> float:
    """How likely a session at this day and time gets done (0..1, 0.5 with no data).

    Uses the same weekday and part of day; Laplace smoothing keeps one
    skipped session from ruling out a whole evening."""
    part = part_of_day(hour)
    done = total = 0
    for e in events:
        if e.kind in ("done", "skip", "move") and e.weekday == weekday and part_of_day(e.hour) == part:
            total += 1
            done += e.kind == "done"
    return (done + 1) / (total + 2)


def findings(events: list[Event]) -> list[tuple[str, dict]]:
    """Plain-language findings as (English template, values), at most five."""
    out: list[tuple[str, dict]] = []
    sessions = [e for e in events if e.kind in ("done", "skip", "move")]
    if len(sessions) < 3:
        return [("Still learning your rhythm: finish or skip a few sessions and tips will get personal.", {})]
    done = [e for e in sessions if e.kind == "done"]
    rate = round(100 * len(done) / len(sessions))
    out.append(("You finish {rate}% of your sessions.", {"rate": rate}))
    parts = Counter(part_of_day(e.hour) for e in done)
    if parts:
        best, _ = parts.most_common(1)[0]
        out.append(("You follow through best in the {part}.", {"part": best}))
    good_days = Counter(e.weekday for e in done)
    if good_days:
        day, count = good_days.most_common(1)[0]
        if count >= 2:
            out.append(("{day} is your most reliable day.", {"day": DAYS[day]}))
    misses = Counter(e.weekday for e in sessions if e.kind != "done")
    if misses:
        day, count = misses.most_common(1)[0]
        if count >= 2:
            out.append(("{day} sessions get skipped or moved most often.", {"day": DAYS[day]}))
    lengths = sorted(e.minutes for e in done if e.minutes)
    if lengths:
        out.append(("Your usual session is about {minutes} minutes.", {"minutes": lengths[len(lengths) // 2]}))
    practice = [e.hour for e in events if e.kind == "practice"]
    if len(practice) >= 3:
        hour = sorted(practice)[len(practice) // 2]
        out.append(("You usually keep your streak around {hour}:00.", {"hour": hour}))
    return out[:6]
