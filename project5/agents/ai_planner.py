"""AI Planner: the model writes the plan, plain code checks it, the model repairs it.

Who does what:

    code   lists every free slot from today to the deadline (the calendar)
    code   sets the weekly budget (sessions and minutes)
    model  writes the curriculum: weekly milestones and sessions in chosen slots
    code   checks the draft (find_problems): real slots only, no slot twice,
           minutes fit the slot, weekly budget kept, every week covered,
           rest days for running
    model  gets the list of problems back and sends a corrected plan

The loop stops when the check passes, after MAX_ROUNDS drafts, or when the
time limit runs out. Then the best draft is cleaned up in code (sessions that
break a rule are dropped, never guessed) and used if it then passes the
check; otherwise the caller falls back to the rule-based planner. So the plan
the user gets always passes the check, whatever the model sends.
"""

from __future__ import annotations

import asyncio
import dataclasses
import datetime as dt
import json
import os
import time
from collections.abc import Awaitable, Callable

from project5.agents import llm
from project5.agents.planner import (
    MIN_SESSION_MINUTES,
    RUNS_PER_WEEK,
    SESSIONS_PER_WEEK,
    build_milestones,
    count_weeks,
    slot_minutes,
    sorted_slots,
)
from project5.agents.researcher import Research
from project5.models import DAYS, Goal, Milestone, Plan, Profile, Session

MAX_ROUNDS = 4
DEFAULT_TIME_LIMIT = 120  # seconds for the whole loop; PLANNER_TIME_LIMIT overrides
MAX_TITLE = 60
MAX_DETAIL = 220
MAX_PROBLEMS_SENT = 12


# ---------- the calendar and the budget (code) ----------

@dataclasses.dataclass
class Slot:
    """One free window the model may use, e.g. W02-Wed."""

    id: str
    week: int
    date: dt.date
    start: str
    minutes: int


@dataclasses.dataclass
class Budget:
    sessions_per_week: int
    minutes_per_week: int
    rest_days: bool  # running: never two days in a row


def slot_calendar(profile: Profile, goal: Goal, today: dt.date) -> list[Slot]:
    """Every usable free slot from today to the deadline, week by week."""
    start_monday = dt.date.fromisoformat(goal.start_date)
    deadline = dt.date.fromisoformat(goal.deadline)
    slots = []
    for week in range(1, count_weeks(goal) + 1):
        monday = start_monday + dt.timedelta(weeks=week - 1)
        for free in sorted_slots(profile.free_slots):
            date = monday + dt.timedelta(days=DAYS.index(free.day))
            if today <= date <= deadline:
                slots.append(Slot(f"W{week:02d}-{free.day}", week, date, free.start, slot_minutes(free)))
    return slots


def weekly_budget(profile: Profile, goal: Goal) -> Budget:
    """Same load as the rule-based planner: level decides, fitness for running."""
    if goal.hobby == "Running":
        per_week = RUNS_PER_WEEK.get(profile.fitness, 3)
    else:
        per_week = SESSIONS_PER_WEEK.get(goal.level, 4)
    return Budget(per_week, per_week * profile.session_minutes, goal.hobby == "Running")


# ---------- the check (code) ----------

Problem = tuple[str, dict]  # (English template, values): sent to the model, translated for the trace


def as_int(value) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return 0


def find_problems(draft: dict, calendar: list[Slot], budget: Budget, weeks: int,
                  resources: list[str]) -> list[Problem]:
    """Every rule the plan must keep. [] means the plan passes."""
    problems: list[Problem] = []
    by_id = {s.id: s for s in calendar}

    milestones = [m for m in draft.get("milestones") or [] if isinstance(m, dict)]
    seen = [as_int(m.get("week")) for m in milestones]
    for week in range(1, weeks + 1):
        count = seen.count(week)
        if count == 0:
            problems.append(("Week {week} has no milestone.", {"week": week}))
        elif count > 1:
            problems.append(("Week {week} has {count} milestones; give it exactly one.",
                             {"week": week, "count": count}))
    for m in milestones:
        week = as_int(m.get("week"))
        if not 1 <= week <= weeks:
            problems.append(("Milestone week {week} is outside weeks 1 to {weeks}.", {"week": week, "weeks": weeks}))
        elif not str(m.get("title", "")).strip():
            problems.append(("The milestone for week {week} has no title.", {"week": week}))

    used: list[Slot] = []
    per_week: dict[int, list[int]] = {}
    for session in draft.get("sessions") or []:
        if not isinstance(session, dict):
            continue
        slot_id = str(session.get("slot", "")).strip() or "?"
        minutes = as_int(session.get("minutes"))
        slot = by_id.get(slot_id)
        if slot is None:
            problems.append(("{slot} is not one of the free slots. Use only the listed slot ids.", {"slot": slot_id}))
            continue
        if slot in used:
            problems.append(("{slot} is used twice. Use each slot at most once.", {"slot": slot_id}))
            continue
        used.append(slot)
        if minutes < MIN_SESSION_MINUTES:
            problems.append(("{slot} is {minutes} min; sessions need at least {least} min.",
                             {"slot": slot_id, "minutes": minutes, "least": MIN_SESSION_MINUTES}))
        if minutes > slot.minutes:
            problems.append(("{slot} is {minutes} min but that free slot is only {most} min.",
                             {"slot": slot_id, "minutes": minutes, "most": slot.minutes}))
        if not str(session.get("title", "")).strip():
            problems.append(("The session in {slot} has no title.", {"slot": slot_id}))
        if resources and session.get("resource") not in resources:
            problems.append(("The session in {slot} uses an unknown resource; pick one from the list.",
                             {"slot": slot_id}))
        per_week.setdefault(slot.week, []).append(minutes)

    for week in sorted({s.week for s in calendar}):
        chosen = per_week.get(week, [])
        if not chosen:
            problems.append(("Week {week} has no sessions; it has free slots, so use at least one.", {"week": week}))
            continue
        if len(chosen) > budget.sessions_per_week:
            problems.append(("Week {week} has {count} sessions; the limit is {limit}.",
                             {"week": week, "count": len(chosen), "limit": budget.sessions_per_week}))
        if sum(chosen) > budget.minutes_per_week:
            problems.append(("Week {week} adds up to {total} min; the weekly budget is {limit} min.",
                             {"week": week, "total": sum(chosen), "limit": budget.minutes_per_week}))

    if budget.rest_days:
        dates = sorted(s.date for s in used)
        for before, after in zip(dates, dates[1:]):
            if (after - before).days == 1:
                problems.append(("Runs on {first} and {second} are on back-to-back days; leave a rest day between.",
                                 {"first": before.isoformat(), "second": after.isoformat()}))
    return problems


def check_plan(draft: dict, calendar: list[Slot], budget: Budget, weeks: int, resources: list[str]) -> list[str]:
    """The same check as readable English sentences (what the model reads)."""
    return [text.format(**values) for text, values in find_problems(draft, calendar, budget, weeks, resources)]


def salvage(draft: dict, calendar: list[Slot], budget: Budget, weeks: int, resources: list[str],
            fallback_milestones: list[Milestone]) -> dict:
    """Keep only the sessions that break no rule; fill in missing milestones.

    Used when the loop ends without a clean draft: the model's good work is
    kept and the rule-breaking parts are removed by code.
    """
    by_id = {s.id: s for s in calendar}
    kept: list[dict] = []
    used: set[str] = set()
    count: dict[int, int] = {}
    total: dict[int, int] = {}
    run_dates: list[dt.date] = []
    sessions = [s for s in draft.get("sessions") or [] if isinstance(s, dict) and str(s.get("slot", "")) in by_id]
    for session in sorted(sessions, key=lambda s: by_id[s["slot"]].date):
        slot = by_id[session["slot"]]
        minutes = min(as_int(session.get("minutes")), slot.minutes)
        if slot.id in used or minutes < MIN_SESSION_MINUTES or not str(session.get("title", "")).strip():
            continue
        if count.get(slot.week, 0) + 1 > budget.sessions_per_week:
            continue
        if total.get(slot.week, 0) + minutes > budget.minutes_per_week:
            continue
        if budget.rest_days and any(abs((slot.date - d).days) == 1 for d in run_dates):
            continue
        resource = session.get("resource") if session.get("resource") in resources else (resources or [""])[0]
        kept.append({**session, "minutes": minutes, "resource": resource})
        used.add(slot.id)
        count[slot.week] = count.get(slot.week, 0) + 1
        total[slot.week] = total.get(slot.week, 0) + minutes
        run_dates.append(slot.date)

    titled: dict[int, dict] = {}
    for m in draft.get("milestones") or []:
        week = as_int(m.get("week")) if isinstance(m, dict) else 0
        if 1 <= week <= weeks and str(m.get("title", "")).strip() and week not in titled:
            titled[week] = m
    milestones = [titled.get(m.week) or {"week": m.week, "title": m.title, "detail": m.detail}
                  for m in fallback_milestones]
    return {"milestones": milestones, "sessions": kept}


# ---------- turning a checked draft into a Plan (code) ----------

def to_plan(draft: dict, goal: Goal, weeks: int, calendar: list[Slot], research: Research) -> Plan:
    by_id = {s.id: s for s in calendar}
    sources = {f"{r.source}: {r.title}" for r in research.resources}
    milestones = sorted(
        (Milestone(as_int(m["week"]), str(m["title"]).strip()[:MAX_TITLE], str(m.get("detail", "")).strip()[:MAX_DETAIL])
         for m in draft["milestones"]),
        key=lambda m: m.week,
    )
    sessions: list[Session] = []
    numbers: dict[int, int] = {}
    for raw in sorted(draft["sessions"], key=lambda s: by_id[s["slot"]].date):
        slot = by_id[raw["slot"]]
        n = numbers.get(slot.week, 0)
        numbers[slot.week] = n + 1
        sessions.append(
            Session(
                id=f"s{slot.week:02d}{n}",
                week=slot.week,
                date=slot.date.isoformat(),
                start=slot.start,
                minutes=as_int(raw["minutes"]),
                title=str(raw["title"]).strip()[:MAX_TITLE],
                detail=str(raw.get("detail", "")).strip()[:MAX_DETAIL],
                resource=raw["resource"] if raw.get("resource") in sources else "",
            )
        )
    return Plan(goal=goal, weeks=weeks, milestones=milestones, sessions=sessions, resources=research.resources)


# ---------- talking to the model ----------

def submit_tool(resources: list[str]) -> dict:
    resource: dict = {"type": "string", "description": "One resource from the list, written exactly."}
    if resources:
        resource["enum"] = resources
    return llm._function(
        "submit_plan",
        "Submit the whole training plan. The app checks it and replies with any problems to fix.",
        {
            "milestones": {
                "type": "array",
                "description": "Exactly one milestone per week, weeks 1 to N.",
                "items": {
                    "type": "object",
                    "properties": {
                        "week": {"type": "integer"},
                        "title": {"type": "string", "description": "Short and checkable, under 60 characters."},
                        "detail": {"type": "string", "description": "One sentence: what good looks like."},
                    },
                    "required": ["week", "title", "detail"],
                    "additionalProperties": False,
                },
            },
            "sessions": {
                "type": "array",
                "description": "Practice sessions. Each one uses one free slot id from the calendar.",
                "items": {
                    "type": "object",
                    "properties": {
                        "slot": {"type": "string", "description": "A slot id from the calendar, e.g. W01-Wed."},
                        "minutes": {"type": "integer"},
                        "title": {"type": "string", "description": "2 to 5 words."},
                        "detail": {"type": "string", "description": "What to do, concrete, one or two sentences."},
                        "resource": resource,
                    },
                    "required": ["slot", "minutes", "title", "detail", "resource"],
                    "additionalProperties": False,
                },
            },
        },
        ["milestones", "sessions"],
    )


PLANNER_INSTRUCTIONS = """You are the Planner inside Hobby Lifestyle. You write a weekly training plan that gets
one person to their hobby goal by the deadline, using only the free time slots the app gives you.

Call submit_plan once with the whole plan. The app checks it with code and tells you every problem;
then call submit_plan again with the whole corrected plan. Never answer in plain text.

Rules the check enforces:
- Use only slot ids from the calendar, each at most once, and no more minutes than the slot has.
- At least {min_minutes} minutes per session.
- Every week that has free slots gets at least one session.
- At most {per_week} sessions and {minutes_per_week} minutes per week.
- Exactly one milestone per week, weeks 1 to {weeks}; the last one is the goal itself.{rest_rule}

Good plans progress week by week from the learner's level to the goal, mix session types (technique,
practice, review), keep sessions near the preferred length of {session_minutes} min, and give each
session a concrete detail the learner can follow without thinking. {language}"""


def brief(profile: Profile, goal: Goal, today: dt.date, calendar: list[Slot], research: Research, weeks: int) -> str:
    """The user message: the goal, the learner, the research and the calendar."""
    skills = f", skills: {', '.join(profile.skills)}" if profile.skills else ""
    lines = [
        f"Goal: {goal.target} ({goal.hobby}, level {goal.level}).",
        f"Today: {today.isoformat()}. Deadline: {goal.deadline}. Weeks: {weeks}.",
        f"Learner: fitness {profile.fitness}, preferred session {profile.session_minutes} min{skills}.",
        "",
        "Learning path from the Researcher (stretch or squeeze it over the weeks):",
        *[f"- {title}: {detail}" for title, detail in research.stages],
        "",
        "Session types that work for this hobby:",
        *[f"- {title}: {template.format(milestone='this week’s milestone', tempo='a steady')}"
          for title, template in research.tasks],
        "",
        "Resources (use these exact names):",
        *[f"- {r.source}: {r.title} ({r.kind})" for r in research.resources],
        "",
        "Calendar of free slots (id | day and date | start | max minutes):",
        *[f"- {s.id} | {DAYS[s.date.weekday()]} {s.date.isoformat()} | {s.start} | {s.minutes}" for s in calendar],
    ]
    return "\n".join(lines)


def planner_instructions(profile: Profile, budget: Budget, weeks: int, lang: str) -> str:
    rest = "\n- Running: never two runs on back-to-back days." if budget.rest_days else ""
    language = "Write every title and detail in Russian." if lang == "ru" else "Write every title and detail in English."
    return PLANNER_INSTRUCTIONS.format(
        min_minutes=MIN_SESSION_MINUTES,
        per_week=budget.sessions_per_week,
        minutes_per_week=budget.minutes_per_week,
        weeks=weeks,
        rest_rule=rest,
        session_minutes=profile.session_minutes,
        language=language,
    )


def env_number(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, "").strip() or default)
    except ValueError:
        return default


def readable_error(error: Exception) -> str:
    """Short, human reason for the trace; never the raw error or the key."""
    name = type(error).__name__
    if "Authentication" in name or "PermissionDenied" in name:
        return "the API key was not accepted"
    if "RateLimit" in name:
        return "the model is busy or out of credit"
    if "Connection" in name or "Timeout" in name:
        return "could not reach the model"
    if "NotFound" in name:
        return "the model name was not found"
    if "BadRequest" in name:
        return "the model rejected the request"
    return "the model could not answer"


# ---------- the loop ----------

@dataclasses.dataclass
class Outcome:
    """What the AI planner did. `plan` is None when the caller must fall back."""

    plan: Plan | None
    rounds: int = 0
    seconds: float = 0.0
    tokens_in: int = 0
    tokens_out: int = 0
    cost: float = 0.0
    reason: str = ""  # why there is no plan, or why the loop stopped early


# report(kind, data) tells the trace what happened:
#   "working"  {"round"}              a request to the model is starting
#   "draft"    {"round", "sessions"}  the model sent a plan
#   "problems" {"problems"}           the check failed (list of Problem)
#   "passed"   {"sessions"}           the check passed
#   "salvaged" {"kept", "removed"}    the best draft was cleaned up in code
Report = Callable[[str, dict], Awaitable[None]]


async def run(
    profile: Profile,
    goal: Goal,
    today: dt.date,
    research: Research,
    lang: str = "en",
    report: Report | None = None,
    api=None,
    limit: float | None = None,
    clock: Callable[[], float] = time.monotonic,
) -> Outcome:
    """Draft -> check -> repair, at most MAX_ROUNDS drafts and `limit` seconds."""

    async def say(kind: str, data: dict) -> None:
        if report:
            await report(kind, data)

    started = clock()
    limit = env_number("PLANNER_TIME_LIMIT", DEFAULT_TIME_LIMIT) if limit is None else limit
    weeks = count_weeks(goal)
    calendar = slot_calendar(profile, goal, today)
    budget = weekly_budget(profile, goal)
    resources = [f"{r.source}: {r.title}" for r in research.resources]
    outcome = Outcome(plan=None)

    def finish() -> Outcome:
        outcome.seconds = round(clock() - started, 1)
        cost = outcome.tokens_in / 1e6 * env_number("PRICE_IN", 0) + outcome.tokens_out / 1e6 * env_number("PRICE_OUT", 0)
        outcome.cost = round(cost, 4)
        return outcome

    if not calendar:
        outcome.reason = "no free slots before the deadline"
        return finish()

    api = api or llm.client()
    options = llm.request_options("planner")
    tool = submit_tool(resources)
    payload: list | str = brief(profile, goal, today, calendar, research, weeks)
    previous: str | None = None
    best: tuple[int, dict] | None = None  # (number of problems, draft): fewest wins

    while True:
        if outcome.rounds >= MAX_ROUNDS:
            outcome.reason = "still had problems after the last draft"
            break
        left = limit - (clock() - started)
        if left <= 0:
            outcome.reason = "time limit reached"
            break
        outcome.rounds += 1
        await say("working", {"round": outcome.rounds})
        try:
            response = await asyncio.wait_for(
                api.responses.create(
                    input=payload,
                    instructions=planner_instructions(profile, budget, weeks, lang),
                    tools=[tool],
                    tool_choice="required",
                    previous_response_id=previous,
                    **options,
                ),
                timeout=left,
            )
        except asyncio.TimeoutError:
            outcome.reason = "time limit reached"
            break
        except Exception as error:  # network, key, quota: fall back instead of failing
            outcome.reason = readable_error(error)
            break

        usage = getattr(response, "usage", None)
        outcome.tokens_in += as_int(getattr(usage, "input_tokens", 0))
        outcome.tokens_out += as_int(getattr(usage, "output_tokens", 0))
        previous = response.id
        calls = [item for item in response.output if getattr(item, "type", "") == "function_call"]
        if not calls:
            outcome.reason = "the model answered without a plan"
            break
        call = calls[-1]
        try:
            draft = json.loads(call.arguments or "{}")
            if not isinstance(draft, dict):
                raise ValueError
            problems = find_problems(draft, calendar, budget, weeks, resources)
        except (TypeError, ValueError, AttributeError):  # JSONDecodeError is a ValueError
            draft, problems = {}, [("The plan was not valid JSON for submit_plan. Send it again.", {})]

        sessions = len(draft.get("sessions") or [])
        await say("draft", {"round": outcome.rounds, "sessions": sessions})
        if draft and (best is None or len(problems) < best[0]):
            best = (len(problems), draft)
        if not problems:
            await say("passed", {"sessions": sessions})
            outcome.plan = to_plan(draft, goal, weeks, calendar, research)
            return finish()

        await say("problems", {"problems": problems})
        shown = [text.format(**values) for text, values in problems[:MAX_PROBLEMS_SENT]]
        more = len(problems) - len(shown)
        feedback = ("The check found these problems:\n- " + "\n- ".join(shown)
                    + (f"\n- ...and {more} more like these." if more > 0 else "")
                    + "\nFix all of them and call submit_plan again with the whole plan.")
        # Answer every call (extra ones too) so the conversation stays valid.
        payload = [{"type": "function_call_output", "call_id": c.call_id,
                    "output": feedback if c is call else "Ignored: send one plan."} for c in calls]

    if best is not None:
        cleaned = salvage(best[1], calendar, budget, weeks, resources, build_milestones(research, weeks))
        if cleaned["sessions"] and not find_problems(cleaned, calendar, budget, weeks, resources):
            outcome.plan = to_plan(cleaned, goal, weeks, calendar, research)
            removed = len(best[1].get("sessions") or []) - len(cleaned["sessions"])
            await say("salvaged", {"kept": len(cleaned["sessions"]), "removed": max(0, removed)})
    return finish()
