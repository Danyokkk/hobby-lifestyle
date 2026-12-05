"""The helpers that build a plan, and the entry points the app calls.

    Researcher  -> a learning path (researcher.py); with an API key it also
                   searches the web for guides, and a link checker opens
                   every link before it is used (web_research.py)
    Planner     -> writes the sessions:
                   with an API key, the AI planner drafts them and the
                   Checker verifies them in code (ai_planner.py);
                   without one, or if the AI planner fails, the rule-based
                   planner places them (planner.py)
    Connector   -> suggests people at the same level   (connector.py)

`plan_goal` runs them in order, reports each step as it happens (for the
live trace on the New goal page) and returns a PlanResult. `make_plan` is
the same flow without the model, for tests and offline use.
"""

from __future__ import annotations

import datetime as dt
from collections.abc import Awaitable, Callable

from project5.agents import ai_planner, guard, llm, web_research
from project5.agents.connector import suggest_people
from project5.agents.planner import build_plan, sorted_slots
from project5.agents.researcher import research
from project5.i18n import tr
from project5.models import LEVELS, AgentStep, Goal, Member, PlanResult, Profile, clean_hobby


def validate_goal(goal: Goal, today: dt.date) -> str:
    """Return a readable problem with the goal, or '' when it is fine."""
    if not goal.hobby.strip():
        return "Pick a hobby first."
    if clean_hobby(goal.hobby) != goal.hobby:
        return "Name your hobby with letters, up to 32 characters."
    if not goal.target.strip():
        return "Describe the goal, for example: Play 5 songs on guitar."
    if len(goal.target) > 80:
        return "Keep the goal under 80 characters."
    if goal.level not in LEVELS:
        return "Pick your level."
    try:
        deadline = dt.date.fromisoformat(goal.deadline)
    except ValueError:
        return "Pick a deadline date."
    if deadline <= today + dt.timedelta(days=6):
        return "Give yourself at least one week."
    if deadline > today + dt.timedelta(weeks=16):
        return "Pick a deadline within 16 weeks. Split bigger goals into steps."
    return ""


Step = Callable[[AgentStep], Awaitable[None]]


def precheck(profile: Profile, goal: Goal, today: dt.date) -> str:
    """A readable reason the plan cannot be built, or ''."""
    problem = validate_goal(goal, today)
    if problem:
        return problem
    if not sorted_slots(profile.free_slots):
        return "Add at least one free time slot of 15 minutes or more in your profile."
    return ""


def _names(goal: Goal, lang: str) -> tuple[str, str]:
    hobby, level = tr(goal.hobby, lang), tr(goal.level, lang)
    if lang == "en":
        hobby, level = hobby.lower(), level.lower()
    return hobby, level


def researcher_step(found, goal: Goal, lang: str) -> AgentStep:
    hobby, level = _names(goal, lang)
    return AgentStep(
        "Researcher",
        tr("Found {resources} guides and a learning path of {stages} stages for {level} {hobby}.", lang)
        .format(resources=len(found.resources), stages=len(found.stages), level=level, hobby=hobby),
    )


def rules_planner_step(plan, lang: str) -> AgentStep:
    per_week = round(len(plan.sessions) / plan.weeks)
    return AgentStep(
        "Planner",
        tr("Placed {sessions} sessions over {weeks} weeks, about {per_week} a week, "
           "only in your free slots.", lang)
        .format(sessions=len(plan.sessions), weeks=plan.weeks, per_week=per_week),
    )


def connector_step(people, goal: Goal, lang: str) -> AgentStep:
    hobby, _ = _names(goal, lang)
    return AgentStep(
        "Connector",
        tr("Found {people} people learning {hobby} at a similar level.", lang).format(people=len(people), hobby=hobby),
    )


def make_plan(
    profile: Profile, goal: Goal, members: list[Member], today: dt.date, lang: str = "en"
) -> PlanResult:
    """Rule-based plan, no model: same input, same plan."""
    problem = precheck(profile, goal, today)
    if problem:
        return PlanResult(ok=False, plan=None, steps=[], error=problem)
    found = research(goal)
    plan = build_plan(profile, goal, found)
    people = suggest_people(goal.hobby, goal.level, members)
    steps = [researcher_step(found, goal, lang), rules_planner_step(plan, lang), connector_step(people, goal, lang)]
    return PlanResult(ok=True, plan=plan, steps=steps)


def problem_text(problems: list, lang: str, limit: int = 2) -> str:
    """Short list for the trace: one example per kind of problem.

    'W01-Sat is used twice (+3 like it); Week 3 has no sessions and 2 more'
    """
    kinds: dict[str, list[dict]] = {}
    for text, values in problems:
        kinds.setdefault(text, []).append(values)
    parts = []
    for text, examples in list(kinds.items())[:limit]:
        part = tr(text, lang).format(**examples[0]).split(";")[0].rstrip(".")
        if len(examples) > 1:
            part += tr(" (+{count} like it)", lang).format(count=len(examples) - 1)
        parts.append(part)
    shown = "; ".join(parts)
    more = sum(len(examples) for examples in list(kinds.values())[limit:])
    if more:
        shown += tr(" and {count} more", lang).format(count=more)
    return shown


async def plan_goal(
    profile: Profile,
    goal: Goal,
    members: list[Member],
    today: dt.date,
    lang: str = "en",
    on_step: Step | None = None,
    on_status: Callable[[str], Awaitable[None]] | None = None,
    use_ai: bool | None = None,
    api=None,
    web: bool | None = None,
) -> PlanResult:
    """Researcher -> AI Planner + Checker (or the rule-based planner) -> Connector.

    on_step gets each finished step for the live trace; on_status gets a short
    "working on it" line while the model thinks. web=False skips the web
    search (it defaults to on whenever the model is used).
    """
    steps: list[AgentStep] = []

    async def step(role: str, summary: str, ok: bool = True) -> None:
        item = AgentStep(role, summary, ok)
        steps.append(item)
        if on_step:
            await on_step(item)

    async def status(text: str) -> None:
        if on_status:
            await on_status(text)

    problem = precheck(profile, goal, today)
    if problem:
        return PlanResult(ok=False, plan=None, steps=steps, error=problem)

    found = research(goal)
    use_ai = llm.enabled() if use_ai is None else use_ai
    if use_ai and api is None:
        # The goal is free text that the web search and the AI planner read: the guard checks it first.
        try:
            passed = await guard.allowed(f"Hobby: {goal.hobby}. Goal: {goal.target}. Level: {goal.level}.")
        except Exception:
            passed = False
        if not passed:
            use_ai, web = False, False
            await step("Checker", tr("The goal text did not pass the safety check, so the built-in planner "
                                     "made the plan.", lang), ok=False)
    if use_ai if web is None else web:
        await status(tr("The Researcher is searching the web for guides...", lang))
        web = await web_research.find(goal, lang, api=api)
        if web.resources:
            found.resources = web.resources
            if web.cached:
                await step("Researcher", tr("Used {count} checked links found for this goal earlier.", lang)
                           .format(count=len(web.resources)))
            else:
                await step("Researcher", tr("Searched the web and proposed {count} guides, videos and drills.", lang)
                           .format(count=web.proposed))
                await step("Checker", tr("Opened every link: kept {kept} that work, dropped {dropped}.", lang)
                           .format(kept=len(web.resources), dropped=max(0, web.proposed - len(web.resources))))
        else:
            await step("Researcher", tr("Web search gave nothing usable ({reason}), so the built-in list is used.",
                                        lang).format(reason=tr(web.reason, lang)), ok=False)
    first = researcher_step(found, goal, lang)
    await step(first.role, first.summary)

    outcome = None
    if use_ai:
        async def report(kind: str, data: dict) -> None:
            if kind == "working":
                text = ("The Planner is writing your plan..." if data["round"] == 1
                        else "The Planner is fixing the plan...")
                await status(tr(text, lang))
            elif kind == "draft":
                text = ("Wrote a draft with {sessions} sessions." if data["round"] == 1
                        else "Sent a corrected plan with {sessions} sessions.")
                await step("Planner", tr(text, lang).format(sessions=data["sessions"]))
            elif kind == "problems":
                await status(tr("Checking the plan...", lang))
                await step("Checker", tr("Found {count} problems and sent them back: {list}.", lang)
                           .format(count=len(data["problems"]), list=problem_text(data["problems"], lang)), ok=False)
            elif kind == "passed":
                await step("Checker", tr("Passed every check: only free slots, no overlaps, "
                                         "weekly time kept, every week covered.", lang))
            elif kind == "salvaged":
                await step("Checker", tr("Kept {kept} sessions from the best draft and removed {removed} "
                                         "that broke the rules.", lang).format(**data))

        outcome = await ai_planner.run(profile, goal, today, found, lang, report=report, api=api)

    if outcome is not None and outcome.plan is not None:
        plan = outcome.plan
    else:
        if outcome is not None:
            await step("Planner", tr("The AI planner stopped ({reason}), so the built-in planner made the plan.", lang)
                       .format(reason=tr(outcome.reason, lang)), ok=False)
        plan = build_plan(profile, goal, found)
        placed = rules_planner_step(plan, lang)
        await step(placed.role, placed.summary)

    people = suggest_people(goal.hobby, goal.level, members)
    last = connector_step(people, goal, lang)
    await step(last.role, last.summary)
    result = PlanResult(ok=True, plan=plan, steps=steps, engine="ai" if outcome and outcome.plan else "rules")
    if outcome is not None:
        result.rounds, result.seconds = outcome.rounds, outcome.seconds
        result.tokens_in, result.tokens_out, result.cost = outcome.tokens_in, outcome.tokens_out, outcome.cost
    return result
