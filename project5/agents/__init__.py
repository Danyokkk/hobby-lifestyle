"""The three helpers that build a plan, and the one entry point the app calls.

    Researcher  -> finds guides and a learning path   (researcher.py)
    Planner     -> places sessions into free slots     (planner.py)
    Connector   -> suggests people at the same level   (connector.py)

`make_plan` runs them in order and returns a PlanResult with a short trace.
To switch to real AI agents later, keep this function's signature and
replace the body of each helper; the UI does not need to change.
"""

from __future__ import annotations

import datetime as dt

from project5.agents.connector import suggest_people
from project5.agents.planner import build_plan, sorted_slots
from project5.agents.researcher import research
from project5.i18n import tr
from project5.models import AgentStep, Goal, Member, PlanResult, Profile


def validate_goal(goal: Goal, today: dt.date) -> str:
    """Return a readable problem with the goal, or '' when it is fine."""
    if not goal.target.strip():
        return "Describe the goal, for example: Play 5 songs on guitar."
    if len(goal.target) > 80:
        return "Keep the goal under 80 characters."
    try:
        deadline = dt.date.fromisoformat(goal.deadline)
    except ValueError:
        return "Pick a deadline date."
    if deadline <= today + dt.timedelta(days=6):
        return "Give yourself at least one week."
    if deadline > today + dt.timedelta(weeks=16):
        return "Pick a deadline within 16 weeks. Split bigger goals into steps."
    return ""


def make_plan(
    profile: Profile, goal: Goal, members: list[Member], today: dt.date, lang: str = "en"
) -> PlanResult:
    steps: list[AgentStep] = []

    problem = validate_goal(goal, today)
    if problem:
        return PlanResult(ok=False, plan=None, steps=steps, error=problem)
    if not sorted_slots(profile.free_slots):
        return PlanResult(
            ok=False,
            plan=None,
            steps=steps,
            error="Add at least one free time slot of 15 minutes or more in your profile.",
        )

    found = research(goal)
    hobby, level = tr(goal.hobby, lang), tr(goal.level, lang)
    if lang == "en":
        hobby, level = hobby.lower(), level.lower()
    steps.append(
        AgentStep(
            "Researcher",
            tr("Found {resources} guides and a learning path of {stages} stages for {level} {hobby}.", lang)
            .format(resources=len(found.resources), stages=len(found.stages), level=level, hobby=hobby),
        )
    )

    plan = build_plan(profile, goal, found)
    per_week = round(len(plan.sessions) / plan.weeks)
    steps.append(
        AgentStep(
            "Planner",
            tr("Placed {sessions} sessions over {weeks} weeks, about {per_week} a week, "
               "only in your free slots.", lang)
            .format(sessions=len(plan.sessions), weeks=plan.weeks, per_week=per_week),
        )
    )

    people = suggest_people(goal.hobby, goal.level, members)
    steps.append(
        AgentStep(
            "Connector",
            tr("Found {people} people learning {hobby} at a similar level.", lang)
            .format(people=len(people), hobby=hobby),
        )
    )
    return PlanResult(ok=True, plan=plan, steps=steps)
