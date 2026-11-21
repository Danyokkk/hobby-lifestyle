"""Planner: turns research into sessions placed in the user's free time.

Deterministic on purpose: the same goal, level, deadline and free slots
always give the same plan. No randomness, no network, no API key.
"""

from __future__ import annotations

import datetime as dt
import math

from project5.agents.researcher import Research
from project5.models import DAYS, FreeSlot, Goal, Milestone, Plan, Profile, Session

MIN_SESSION_MINUTES = 15
MAX_WEEKS = 16

# How many sessions per week we aim for, before free time limits it.
SESSIONS_PER_WEEK = {"Beginner": 4, "Intermediate": 5, "Advanced": 5}
# Running is hard on the body, so fitness decides the load instead.
RUNS_PER_WEEK = {"Light": 3, "Moderate": 4, "Active": 5}


# ---------- small time helpers ----------

def to_minutes(hhmm: str) -> int:
    """'18:30' -> 1110 minutes after midnight."""
    hours, minutes = hhmm.split(":")
    return int(hours) * 60 + int(minutes)


def slot_minutes(slot: FreeSlot) -> int:
    return to_minutes(slot.end) - to_minutes(slot.start)


def monday_of(day: dt.date) -> dt.date:
    return day - dt.timedelta(days=day.weekday())


def count_weeks(goal: Goal) -> int:
    """Whole weeks between the start Monday and the deadline (1..16)."""
    start = dt.date.fromisoformat(goal.start_date)
    deadline = dt.date.fromisoformat(goal.deadline)
    days = (deadline - start).days + 1
    return max(1, min(MAX_WEEKS, math.ceil(days / 7)))


# ---------- choosing slots ----------

def sorted_slots(slots: list[FreeSlot]) -> list[FreeSlot]:
    """Usable slots in week order, at most one per day (the longest wins)."""
    best: dict[str, FreeSlot] = {}
    for slot in slots:
        if slot.day not in DAYS or slot_minutes(slot) < MIN_SESSION_MINUTES:
            continue
        if slot.day not in best or slot_minutes(slot) > slot_minutes(best[slot.day]):
            best[slot.day] = slot
    return sorted(best.values(), key=lambda s: (DAYS.index(s.day), s.start))


def pick_spread(slots: list[FreeSlot], count: int, no_back_to_back: bool) -> list[FreeSlot]:
    """Pick `count` slots spread across the week.

    With no_back_to_back (running) two picked slots never fall on
    neighbouring days, so the body gets a rest day in between.
    """
    if no_back_to_back:
        rested: list[FreeSlot] = []
        for slot in slots:
            day = DAYS.index(slot.day)
            if all(abs(day - DAYS.index(s.day)) > 1 for s in rested):
                rested.append(slot)
            if len(rested) == count:
                break
        return rested
    if count >= len(slots):
        return slots
    # Evenly spaced indexes, e.g. 4 out of 6 slots -> 0, 2, 3, 4.
    step = len(slots) / count
    return [slots[round(i * step)] for i in range(count)]


# ---------- the plan ----------

def build_milestones(research: Research, weeks: int) -> list[Milestone]:
    """Stretch or squeeze the learning path over the available weeks.

    The last week is always the final stage, so the plan ends on the goal.
    """
    stages = research.stages
    milestones = []
    for week in range(1, weeks + 1):
        if weeks == 1:
            index = len(stages) - 1
        else:
            index = round((week - 1) * (len(stages) - 1) / (weeks - 1))
        title, detail = stages[index]
        milestones.append(Milestone(week=week, title=title, detail=detail))
    return milestones


def build_plan(profile: Profile, goal: Goal, research: Research) -> Plan:
    """Place sessions for every week of the goal into the free slots."""
    weeks = count_weeks(goal)
    milestones = build_milestones(research, weeks)
    slots = sorted_slots(profile.free_slots)

    if goal.hobby == "Running":
        per_week = RUNS_PER_WEEK.get(profile.fitness, 3)
    else:
        per_week = SESSIONS_PER_WEEK.get(goal.level, 4)
    chosen = pick_spread(slots, per_week, no_back_to_back=goal.hobby == "Running")

    start_monday = dt.date.fromisoformat(goal.start_date)
    deadline = dt.date.fromisoformat(goal.deadline)
    sessions: list[Session] = []
    for milestone in milestones:
        week_monday = start_monday + dt.timedelta(weeks=milestone.week - 1)
        for n, slot in enumerate(chosen):
            date = week_monday + dt.timedelta(days=DAYS.index(slot.day))
            if date > deadline:
                continue
            title, template = research.tasks[n % len(research.tasks)]
            # Tempo creeps up 6 bpm a week: small, steady progress.
            tempo = 60 + 6 * (milestone.week - 1)
            detail = template.format(milestone=milestone.title.lower(), tempo=tempo)
            resource = research.resources[(milestone.week + n) % len(research.resources)]
            sessions.append(
                Session(
                    id=f"s{milestone.week:02d}{n}",
                    week=milestone.week,
                    date=date.isoformat(),
                    start=slot.start,
                    minutes=min(profile.session_minutes, slot_minutes(slot)),
                    title=title,
                    detail=detail,
                    resource=f"{resource.source}: {resource.title}",
                    template=template,
                    milestone=milestone.title,
                    tempo=tempo,
                )
            )
    return Plan(
        goal=goal,
        weeks=weeks,
        milestones=milestones,
        sessions=sessions,
        resources=research.resources,
    )


# ---------- moving sessions around ----------

def open_slots(
    profile: Profile,
    sessions: list[Session],
    after: dt.date,
    days: int = 14,
    skip_id: str = "",
    busy: dict | None = None,
) -> list[tuple[str, str, int]]:
    """Free windows from `after` (inclusive) on that have no session yet.

    Returns (iso date, start, minutes available). Used by Move and by the
    voice planner to find a new place for a session. `busy` (from the
    user's own calendar) cuts the busy part out of a slot.
    """
    from project5.agents.calendar import free_part

    taken = {s.date for s in sessions if s.id != skip_id and s.status != "skipped"}
    result = []
    for offset in range(days):
        date = after + dt.timedelta(days=offset)
        day_name = DAYS[date.weekday()]
        if date.isoformat() in taken:
            continue
        for slot in sorted_slots(profile.free_slots):
            if slot.day != day_name:
                continue
            part = free_part(date.isoformat(), to_minutes(slot.start), to_minutes(slot.end), busy or {},
                             MIN_SESSION_MINUTES)
            if part:
                start = f"{part[0] // 60:02d}:{part[0] % 60:02d}"
                result.append((date.isoformat(), start, part[1] - part[0]))
    return result
