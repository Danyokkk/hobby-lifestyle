"""Starting data, so the app is useful the moment it opens.

The active goal always sits in week 3 of 8: it started on the Monday two
weeks before today. Past sessions get a realistic, uneven history (a couple
skipped, the rest done) instead of a perfect record.
"""

from __future__ import annotations

import datetime as dt

from project5.agents import make_plan
from project5.agents.habits import Event, dump
from project5.agents.planner import monday_of
from project5.models import FreeSlot, Goal, Member, Plan, Profile, Session
from project5.store import to_json

ME = "Demo"  # the "Try the demo" account; real accounts use the name given at sign-up

# Points you earned before this goal (an earlier drawing goal, older sessions).
EARLIER_POINTS = 412


def profile() -> Profile:
    return Profile(
        name=ME,
        fitness="Moderate",
        session_minutes=45,
        skills=["Open chords G, C, D", "Reading chord charts", "Basic sketching"],
        free_slots=[
            FreeSlot("f1", "Mon", "18:30", "19:30"),
            FreeSlot("f2", "Tue", "07:00", "07:40"),
            FreeSlot("f3", "Wed", "19:00", "20:00"),
            FreeSlot("f4", "Thu", "20:15", "21:00"),
            FreeSlot("f5", "Sat", "10:00", "12:00"),
            FreeSlot("f6", "Sun", "17:30", "18:30"),
        ],
    )


def goal(today: dt.date) -> Goal:
    start = monday_of(today) - dt.timedelta(weeks=2)
    return Goal(
        hobby="Guitar",
        target="Play 5 songs on guitar",
        level="Beginner",
        start_date=start.isoformat(),
        deadline=(start + dt.timedelta(weeks=8, days=-1)).isoformat(),
    )


def members() -> list[Member]:
    """Example people for tests and the planner's people step. Never shown in the app:
    the leaderboard and Connect list real accounts only."""
    return [
        Member("u1", "Sasha", "SM", "Guitar", "Beginner", 1137, 9, "Kirov", True, ["Guitar", "Running"], "", "rose"),
        Member("u2", "Igor", "IV", "Guitar", "Beginner", 862, 4, "Hobart", True, ["Guitar", "Chess"], "", "ocean"),
        Member("u3", "Marta", "MK", "Guitar", "Intermediate", 1490, 17, "Warsaw", True, ["Guitar", "Drawing"], "",
               "grape"),
        Member("u4", "Oleh", "OP", "Guitar", "Beginner", 403, 2, "Odesa", True, ["Guitar"], "", "sand"),
        Member("u5", "Lina", "LS", "Guitar", "Advanced", 2216, 31, "Vilnius", True, ["Guitar", "Running", "Drawing"],
               "", "forest"),
        Member("u6", "Tomas", "TR", "Running", "Intermediate", 1873, 12, "Riga", True, ["Running", "Chess"], "",
               "ocean"),
        Member("u7", "Iryna", "IH", "Running", "Beginner", 691, 6, "Kharkiv", True, ["Running", "Drawing"], "",
               "ember"),
        Member("u8", "Petro", "PD", "Chess", "Intermediate", 1322, 8, "Paphos", True, ["Chess", "Guitar"], "",
               "forest"),
        Member("u9", "Nadia", "NB", "Chess", "Beginner", 257, 1, "Zurich", True, ["Chess"], "", "rose"),
        Member("u10", "Ruta", "RJ", "Drawing", "Beginner", 548, 5, "Kaunas", True, ["Drawing", "Guitar"], "", "sand"),
        Member("u11", "Andrii", "AT", "Drawing", "Intermediate", 1064, 11, "Nicosia", False, ["Drawing"], "", "grape"),
        Member("u12", "Kateryna", "KZ", "Guitar", "Beginner", 978, 7, "London", True, ["Guitar", "Drawing"], "",
               "ember"),
    ]


def plan(today: dt.date) -> Plan:
    """The active guitar plan, with history filled in up to yesterday."""
    result = make_plan(profile(), goal(today), [], today)
    assert result.plan is not None, result.error
    past = [s for s in result.plan.sessions if s.date < today.isoformat()]
    for n, session in enumerate(past):
        # Skip the 3rd and the 8th session; everything else was done.
        session.status = "skipped" if n in (2, 7) else "done"
        session.reminder = False
    return result.plan


def practice_days(sessions: list[Session], today: dt.date) -> list[str]:
    """Days the 10-minute daily practice was done: most rest days since the
    goal started, but not every one (and never today, so there is something
    left to do)."""
    session_days = {s.date for s in sessions}
    start = min((dt.date.fromisoformat(s.date) for s in sessions), default=today)
    days = []
    day = start
    n = 0
    while day < today:
        iso = day.isoformat()
        if iso not in session_days:
            n += 1
            if n % 4 != 2:  # one rest day in four was simply missed
                days.append(iso)
        day += dt.timedelta(days=1)
    return days


def history_days(goal: Goal, today: dt.date) -> list[str]:
    """Active days before this goal started (an earlier drawing goal), so the
    streak calendar has a few months of history. Roughly one day in nine was
    missed and covered by a streak freeze; never two in the same week."""
    start = dt.date.fromisoformat(goal.start_date)
    first = start - dt.timedelta(days=75)
    days, day, n = [], first, 0
    while day < start:
        n += 1
        if n % 9 != 0:
            days.append(day.isoformat())
        day += dt.timedelta(days=1)
    return days


def habit_events(sessions: list[Session]) -> list[Event]:
    """What the app has learned so far, from the sessions already done or skipped."""
    events = []
    for s in sessions:
        if s.status in ("done", "skipped"):
            when = dt.date.fromisoformat(s.date)
            events.append(Event("done" if s.status == "done" else "skip", when.weekday(),
                                int(s.start[:2]), s.minutes))
    return events


def demo_account(today: dt.date) -> dict:
    """Saved progress for a "Try the demo" account: a guitar goal in week 3 of 8."""
    demo = plan(today)
    me = profile()
    me.hobbies = ["Drawing"]  # the earlier goal
    return {
        "profile": to_json(me), "goal": to_json(demo.goal), "plan_weeks": demo.weeks,
        "milestones": to_json(demo.milestones), "sessions": to_json(demo.sessions),
        "resources": to_json(demo.resources), "practice_days": practice_days(demo.sessions, today),
        "history_days": history_days(demo.goal, today), "earlier_points": EARLIER_POINTS, "goals_completed": 1,
        "habits": dump(habit_events(demo.sessions), []),
    }
