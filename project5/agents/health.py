"""Plan health check: finds problems in the plan and progress, and fixes them.

Plain code, no model, so it runs on every change and gives the same answer
every time. Each check looks at what is planned from today on (and at the
recent past for pace), and each problem carries a one-tap fix:

    left_open      past sessions still marked as planned     -> mark them skipped
    outside_free   sessions no longer inside your free time  -> move them into it
    calendar       sessions during busy times in your calendar -> move them
    double_booked  two sessions on one day                   -> move the later one
    heavy_week     a week far heavier than the rest           -> move one session out
    slipping       sessions at times you usually skip         -> move them to better times
    behind_pace    too few sessions done to reach the goal    -> book a catch-up session

`check` lists the problems; `fix` changes the sessions in place and says how
many it changed. Texts are English templates; the app translates them.
"""

from __future__ import annotations

import dataclasses
import datetime as dt
import statistics
from collections import defaultdict

from project5.agents.adjust import best_option, fit_around_busy
from project5.agents.calendar import Busy, clashes
from project5.agents.habits import Event, follow_through, part_of_day
from project5.agents.planner import MIN_SESSION_MINUTES, open_slots, to_minutes
from project5.models import DAYS, Goal, Profile, Session

LOOK_AHEAD_DAYS = 7
SLIPPING_BELOW = 0.34  # follow-through under this, with enough history, counts as slipping
SLIPPING_MIN_EVENTS = 3
PACE_MIN_PAST = 3  # judge the pace only after a few sessions
PACE_BELOW = 0.6  # done / past under this is behind
HEAVY_RATIO = 1.5  # a week with this many times the usual minutes...
HEAVY_EXTRA = 60  # ...and at least this many minutes more is heavy

ORDER = ("calendar", "outside_free", "double_booked", "behind_pace", "heavy_week", "slipping", "left_open")


@dataclasses.dataclass
class Issue:
    kind: str  # one of ORDER
    severity: str  # "high" | "medium" | "low"
    text: str  # English template
    values: dict
    fix: str  # English label of the one-tap fix
    session_ids: list[str]


def _end(session: Session) -> int:
    return to_minutes(session.start) + session.minutes


def _upcoming(sessions: list[Session], today: dt.date) -> list[Session]:
    return [s for s in sessions if s.status == "planned" and s.date >= today.isoformat()]


def _inside_free_time(session: Session, profile: Profile) -> bool:
    day = DAYS[dt.date.fromisoformat(session.date).weekday()]
    start, end = to_minutes(session.start), _end(session)
    return any(slot.day == day and to_minutes(slot.start) <= start and end <= to_minutes(slot.end)
               for slot in profile.free_slots)


def _week_minutes(sessions: list[Session]) -> dict[int, int]:
    minutes: dict[int, int] = defaultdict(int)
    for s in sessions:
        if s.status != "skipped":
            minutes[s.week] += s.minutes
    return minutes


def _slipping(session: Session, events: list[Event]) -> bool:
    weekday = dt.date.fromisoformat(session.date).weekday()
    hour = to_minutes(session.start) // 60
    seen = sum(1 for e in events if e.kind in ("done", "skip", "move") and e.weekday == weekday
               and part_of_day(e.hour) == part_of_day(hour))
    return seen >= SLIPPING_MIN_EVENTS and follow_through(events, weekday, hour) < SLIPPING_BELOW


def _double_booked(upcoming: list[Session]) -> list[Session]:
    """The later session of each pair that shares a day."""
    by_day: dict[str, list[Session]] = defaultdict(list)
    for s in upcoming:
        by_day[s.date].append(s)
    return [s for day in by_day.values() for s in sorted(day, key=lambda s: s.start)[1:]]


def _heavy_weeks(sessions: list[Session], today: dt.date) -> list[int]:
    minutes = _week_minutes(sessions)
    if len(minutes) < 3:
        return []
    usual = statistics.median(minutes.values())
    upcoming_weeks = {s.week for s in _upcoming(sessions, today)}
    return sorted(w for w, m in minutes.items()
                  if w in upcoming_weeks and m >= usual * HEAVY_RATIO and m - usual >= HEAVY_EXTRA)


def _pace(sessions: list[Session], today: dt.date) -> tuple[int, int, int] | None:
    """(done, past, percent of the plan likely done) when behind, else None."""
    past = [s for s in sessions if s.date < today.isoformat()]
    if len(past) < PACE_MIN_PAST:
        return None
    done = sum(1 for s in past if s.status == "done")
    rate = done / len(past)
    if rate >= PACE_BELOW:
        return None
    future = len(_upcoming(sessions, today))
    percent = round(100 * (done + rate * future) / (len(past) + future))
    return done, len(past), percent


def check(profile: Profile, goal: Goal, sessions: list[Session], today: dt.date,
          busy: Busy | None = None, events: list[Event] | None = None) -> list[Issue]:
    """Every problem found, the most urgent first."""
    busy, events = busy or {}, events or []
    upcoming = _upcoming(sessions, today)
    issues: list[Issue] = []

    left = [s for s in sessions if s.status == "planned" and s.date < today.isoformat()]
    if left:
        issues.append(Issue("left_open", "low", "{count} past sessions are still open. Mark what you did as done.",
                            {"count": len(left)}, "Mark them skipped", [s.id for s in left]))

    outside = [s for s in upcoming if not _inside_free_time(s, profile)]
    if outside:
        issues.append(Issue("outside_free", "high", "{count} sessions are outside your free time.",
                            {"count": len(outside)}, "Move into free time", [s.id for s in outside]))

    clashing = [s for s in upcoming if clashes(s.date, to_minutes(s.start), s.minutes, busy)]
    if clashing:
        issues.append(Issue("calendar", "high", "{count} sessions clash with busy times in your calendar.",
                            {"count": len(clashing)}, "Move them", [s.id for s in clashing]))

    doubled = _double_booked(upcoming)
    if doubled:
        issues.append(Issue("double_booked", "medium", "{count} days have two sessions.",
                            {"count": len(doubled)}, "Spread them out", [s.id for s in doubled]))

    for week in _heavy_weeks(sessions, today):
        week_sessions = [s for s in upcoming if s.week == week]
        issues.append(Issue("heavy_week", "medium", "Week {week} is much heavier than the others ({minutes} min).",
                            {"week": week, "minutes": _week_minutes(sessions)[week]}, "Move one session out",
                            [s.id for s in week_sessions]))

    slipping = [s for s in upcoming if _slipping(s, events)]
    if slipping:
        issues.append(Issue("slipping", "medium", "{count} sessions are at times you usually skip.",
                            {"count": len(slipping)}, "Move to better times", [s.id for s in slipping]))

    pace = _pace(sessions, today)
    week_ahead = (today + dt.timedelta(days=LOOK_AHEAD_DAYS)).isoformat()
    booked_extra = any(s.id.startswith("x") and s.date <= week_ahead for s in upcoming)
    if pace and goal.deadline >= today.isoformat() and not booked_extra:
        done, past, percent = pace
        issues.append(Issue("behind_pace", "high",
                            "You finished {done} of {past} sessions so far. At this pace you will do about "
                            "{percent}% of the plan by the deadline.",
                            {"done": done, "past": past, "percent": percent}, "Add a catch-up session", []))

    issues.sort(key=lambda i: ORDER.index(i.kind))
    return issues


def _relocate(session: Session, profile: Profile, sessions: list[Session], after: dt.date, goal: Goal,
              busy: Busy, events: list[Event], better_than: float | None = None) -> bool:
    """Moves one session to the best open time in the next week (not past the deadline)."""
    options = [o for o in open_slots(profile, sessions, after, LOOK_AHEAD_DAYS, session.id, busy)
               if o[0] <= goal.deadline]
    if better_than is not None:  # only times the user really follows through on
        options = [o for o in options
                   if follow_through(events, dt.date.fromisoformat(o[0]).weekday(), to_minutes(o[1]) // 60)
                   > better_than]
    choice = best_option(options, events, session.minutes)
    if choice is None:
        return False
    date, start, available = choice
    session.date, session.start, session.minutes = date, start, min(session.minutes, available)
    session.week = max(1, (dt.date.fromisoformat(date) - dt.date.fromisoformat(goal.start_date)).days // 7 + 1)
    return True


def _catch_up(profile: Profile, goal: Goal, sessions: list[Session], today: dt.date, busy: Busy,
              events: list[Event]) -> Session | None:
    """A new session like the next planned one, at the best open time this week."""
    model = next((s for s in sorted(_upcoming(sessions, today), key=lambda s: (s.date, s.start))), None)
    if model is None:
        model = next((s for s in reversed(sessions)), None)
    if model is None:
        return None
    options = [o for o in open_slots(profile, sessions, today, LOOK_AHEAD_DAYS, busy=busy) if o[0] <= goal.deadline]
    choice = best_option(options, events, model.minutes)
    if choice is None:
        return None
    date, start, available = choice
    number = 1 + max([int(s.id[1:]) for s in sessions if s.id[:1] == "x" and s.id[1:].isdigit()] or [0])
    week = max(1, (dt.date.fromisoformat(date) - dt.date.fromisoformat(goal.start_date)).days // 7 + 1)
    return dataclasses.replace(model, id=f"x{number:02d}", week=week, date=date, start=start,
                               minutes=max(MIN_SESSION_MINUTES, min(model.minutes, available)), status="planned")


def fix(kind: str, profile: Profile, goal: Goal, sessions: list[Session], today: dt.date,
        busy: Busy | None = None, events: list[Event] | None = None) -> int:
    """Applies the fix for one kind of problem; returns how many sessions changed.

    `sessions` is changed in place (a catch-up session is appended)."""
    busy, events = busy or {}, events or []
    issue = next((i for i in check(profile, goal, sessions, today, busy, events) if i.kind == kind), None)
    if issue is None:
        return 0
    by_id = {s.id: s for s in sessions}
    targets = [by_id[i] for i in issue.session_ids if i in by_id]
    changed = 0

    if kind == "left_open":
        for s in targets:
            s.status, s.reminder = "skipped", False
        changed = len(targets)
    elif kind == "calendar":
        changed = len(fit_around_busy(profile, sessions, busy, today, events))
    elif kind in ("outside_free", "double_booked"):
        for s in targets:
            if _relocate(s, profile, sessions, max(today, dt.date.fromisoformat(s.date)), goal, busy, events):
                changed += 1
            elif kind == "outside_free":  # no room anywhere: better skipped than impossible
                s.status, s.reminder = "skipped", False
                changed += 1
    elif kind == "heavy_week":
        longest = max(targets, key=lambda s: (s.minutes, s.date), default=None)
        if longest is not None:
            next_monday = dt.date.fromisoformat(goal.start_date) + dt.timedelta(weeks=longest.week)
            changed = int(_relocate(longest, profile, sessions, max(today, next_monday), goal, busy, events))
    elif kind == "slipping":
        for s in targets:  # each one moves within its own week
            day = dt.date.fromisoformat(s.date)
            here = follow_through(events, day.weekday(), to_minutes(s.start) // 60)
            week_start = max(today, day - dt.timedelta(days=day.weekday()))
            changed += _relocate(s, profile, sessions, week_start, goal, busy, events, better_than=here)
    elif kind == "behind_pace":
        extra = _catch_up(profile, goal, sessions, today, busy, events)
        if extra is not None:
            sessions.append(extra)
            changed = 1

    sessions.sort(key=lambda s: (s.date, s.start))
    return changed


def fix_all(profile: Profile, goal: Goal, sessions: list[Session], today: dt.date,
            busy: Busy | None = None, events: list[Event] | None = None) -> int:
    """Fixes every problem that has a fix, most urgent first."""
    total = 0
    for kind in ORDER:
        total += fix(kind, profile, goal, sessions, today, busy, events)
    return total
