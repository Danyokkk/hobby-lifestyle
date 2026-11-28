"""The AI planner loop with a fake model: draft -> code check -> repair -> fallback.

No network and no key: FakeModel plays the model's part and records what
the app sent it, so these tests show exactly what code decides and what
the model decides.
"""

import asyncio
import datetime as dt
import json
from types import SimpleNamespace as NS

from project5 import seed
from project5.agents import ai_planner, plan_goal
from project5.agents.planner import to_minutes
from project5.agents.researcher import research
from project5.models import DAYS, Goal

TODAY = dt.date(2026, 11, 14)  # a Saturday


def goal(hobby="Guitar", weeks=4):
    start = TODAY - dt.timedelta(days=TODAY.weekday())
    return Goal(hobby, "Play 3 songs", "Beginner", start.isoformat(),
                (start + dt.timedelta(weeks=weeks, days=-1)).isoformat())


def setup(hobby="Guitar"):
    profile, g = seed.profile(), goal(hobby)
    found = research(g)
    calendar = ai_planner.slot_calendar(profile, g, TODAY)
    budget = ai_planner.weekly_budget(profile, g)
    resources = [f"{r.source}: {r.title}" for r in found.resources]
    return profile, g, found, calendar, budget, resources


def good_draft(calendar, budget, resources, weeks=4, rest_days=False):
    """What a well-behaved model sends: legal slots, within budget, every week."""
    sessions, last = [], None
    for week in range(1, weeks + 1):
        count = 0
        for slot in (s for s in calendar if s.week == week):
            if count == budget.sessions_per_week:
                break
            if rest_days and last and (slot.date - last).days < 2:
                continue
            minutes = min(slot.minutes, budget.minutes_per_week // budget.sessions_per_week)
            sessions.append({"slot": slot.id, "minutes": minutes, "title": "Chord changes",
                             "detail": "Two minutes per pair.", "resource": resources[0]})
            count, last = count + 1, slot.date
    milestones = [{"week": w, "title": f"Stage {w}", "detail": "Clean and steady."} for w in range(1, weeks + 1)]
    return {"milestones": milestones, "sessions": sessions}


class FakeModel:
    """Replies with the given drafts in order (a draft may be an Exception to raise)."""

    def __init__(self, *drafts):
        self.drafts = list(drafts)
        self.calls = []
        self.responses = self

    async def create(self, **kwargs):
        self.calls.append(kwargs)
        draft = self.drafts[min(len(self.calls), len(self.drafts)) - 1]
        if isinstance(draft, Exception):
            raise draft
        n = len(self.calls)
        call = NS(type="function_call", name="submit_plan", arguments=json.dumps(draft), call_id=f"c{n}")
        return NS(id=f"r{n}", output=[call], usage=NS(input_tokens=1000, output_tokens=500))


def run(model, hobby="Guitar", **kwargs):
    profile, g = seed.profile(), goal(hobby)
    events = []

    async def on_step(step):
        events.append(step)

    result = asyncio.run(plan_goal(profile, g, seed.members(), TODAY, on_step=on_step, use_ai=True, api=model,
                                   web=False, **kwargs))
    return result, events


def inside_free_time(profile, session):
    day = DAYS[dt.date.fromisoformat(session.date).weekday()]
    return any(s.day == day and to_minutes(s.start) <= to_minutes(session.start)
               and to_minutes(session.start) + session.minutes <= to_minutes(s.end) for s in profile.free_slots)


# ---------- the check (pure code) ----------

def test_good_draft_passes():
    _, _, _, calendar, budget, resources = setup()
    assert ai_planner.check_plan(good_draft(calendar, budget, resources), calendar, budget, 4, resources) == []


def test_check_catches_each_rule():
    _, _, _, calendar, budget, resources = setup()
    draft = good_draft(calendar, budget, resources)
    first = draft["sessions"][0]
    draft["sessions"] += [
        {**first},  # same slot twice
        {**first, "slot": "W09-Mon"},  # not a free slot
    ]
    draft["sessions"][1]["minutes"] = 999  # longer than the slot
    draft["sessions"] = [s for s in draft["sessions"] if not s["slot"].startswith("W03")]  # empty week
    draft["milestones"] = draft["milestones"][:-1]  # week 4 has no milestone
    problems = "\n".join(ai_planner.check_plan(draft, calendar, budget, 4, resources))
    assert "used twice" in problems
    assert "W09-Mon is not one of the free slots" in problems
    assert "but that free slot is only" in problems
    assert "Week 3 has no sessions" in problems
    assert "Week 4 has no milestone" in problems


def test_check_counts_the_weekly_budget():
    _, _, _, calendar, budget, resources = setup()
    tight = ai_planner.Budget(sessions_per_week=1, minutes_per_week=20, rest_days=False)
    problems = " ".join(ai_planner.check_plan(good_draft(calendar, budget, resources), calendar, tight, 4, resources))
    assert "the limit is 1" in problems and "the weekly budget is 20 min" in problems


def test_check_wants_rest_days_for_running():
    _, _, _, calendar, _, resources = setup("Running")
    budget = ai_planner.Budget(7, 7 * 60, rest_days=True)
    every_day = {"milestones": [{"week": w, "title": "Run", "detail": ""} for w in range(1, 5)],
                 "sessions": [{"slot": s.id, "minutes": 20, "title": "Easy run", "detail": "", "resource": resources[0]}
                              for s in calendar]}
    assert any("back-to-back" in p for p in ai_planner.check_plan(every_day, calendar, budget, 4, resources))


# ---------- the loop ----------

def test_model_plan_is_used_when_it_passes():
    _, _, _, calendar, budget, resources = setup()
    model = FakeModel(good_draft(calendar, budget, resources))
    result, events = run(model)
    assert result.ok and result.engine == "ai" and result.rounds == 1
    assert [e.role for e in events] == ["Researcher", "Planner", "Checker", "Connector"]
    assert all(e.ok for e in events)
    assert result.tokens_in == 1000 and result.tokens_out == 500
    # Code, not the model, decides the dates and times.
    assert all(inside_free_time(seed.profile(), s) for s in result.plan.sessions)
    assert model.calls[0]["tool_choice"] == "required"
    assert "W01-Sat" in model.calls[0]["input"] or "W02-Mon" in model.calls[0]["input"]


def test_problems_go_back_and_the_repair_is_used():
    _, _, _, calendar, budget, resources = setup()
    good = good_draft(calendar, budget, resources)
    bad = {**good, "sessions": good["sessions"] + [{**good["sessions"][0], "slot": "W02-Xyz"}]}
    model = FakeModel(bad, good)
    result, events = run(model)
    assert result.engine == "ai" and result.rounds == 2
    second = model.calls[1]
    assert second["previous_response_id"] == "r1"
    feedback = second["input"][0]
    assert feedback["type"] == "function_call_output" and feedback["call_id"] == "c1"
    assert "W02-Xyz is not one of the free slots" in feedback["output"]
    checker = [e for e in events if e.role == "Checker"]
    assert [e.ok for e in checker] == [False, True]


def test_stops_after_four_drafts_and_cleans_up_in_code():
    _, _, _, calendar, budget, resources = setup()
    good = good_draft(calendar, budget, resources)
    bad = {**good, "sessions": good["sessions"] + [{**good["sessions"][0]}]}  # one slot used twice
    model = FakeModel(bad)
    result, events = run(model)
    assert len(model.calls) == ai_planner.MAX_ROUNDS
    assert result.engine == "ai"  # the duplicate was dropped by code, the rest kept
    assert len(result.plan.sessions) == len(good["sessions"])
    assert "removed 1" in events[-2].summary


def test_falls_back_to_rules_when_the_model_fails():
    result, events = run(FakeModel(ConnectionError("offline")))
    assert result.ok and result.engine == "rules"
    stop = next(e for e in events if not e.ok)
    assert "built-in planner" in stop.summary and "could not reach the AI service" in stop.summary
    assert len(result.plan.sessions) > 0


def test_falls_back_when_nothing_can_be_saved():
    nonsense = {"milestones": [], "sessions": [{"slot": "W99-Mon", "minutes": 30, "title": "x", "detail": "",
                                                "resource": ""}]}
    result, _ = run(FakeModel(nonsense))
    assert result.engine == "rules" and result.plan.sessions


def test_time_limit_stops_the_loop():
    _, _, _, calendar, budget, resources = setup()
    good = good_draft(calendar, budget, resources)
    bad = {**good, "sessions": good["sessions"] + [{**good["sessions"][0], "slot": "nope"}]}
    ticks = iter(range(0, 1000, 100))  # every clock read is 100 s later
    profile, g = seed.profile(), goal()
    outcome = asyncio.run(ai_planner.run(profile, g, TODAY, research(g), api=FakeModel(bad), limit=250,
                                         clock=lambda: next(ticks)))
    assert outcome.reason == "time limit reached"
    assert outcome.rounds < ai_planner.MAX_ROUNDS
    assert outcome.plan is not None  # best draft, cleaned up in code


def test_cost_uses_prices_per_million_tokens(monkeypatch):
    monkeypatch.setenv("PRICE_IN", "2")
    monkeypatch.setenv("PRICE_OUT", "10")
    _, _, _, calendar, budget, resources = setup()
    result, _ = run(FakeModel(good_draft(calendar, budget, resources)))
    assert result.cost == round(1000 / 1e6 * 2 + 500 / 1e6 * 10, 4)


def test_the_trace_never_names_the_model(monkeypatch):
    """What the user reads must not say which AI model is behind the Planner."""
    monkeypatch.setenv("MODEL", "secret-model-name-9")
    _, _, _, calendar, budget, resources = setup()
    result, events = run(FakeModel(good_draft(calendar, budget, resources)))
    text = " ".join(e.summary for e in events)
    assert "secret-model-name-9" not in text and "gpt" not in text.lower()
