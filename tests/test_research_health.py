"""Web research (search agent + link checker) and the plan health check."""

import asyncio
import dataclasses
import datetime as dt
import json
from types import SimpleNamespace as NS

import httpx

from project5 import seed
from project5.agents import health, llm, make_plan, plan_goal, web_research
from project5.agents.habits import Event
from project5.agents.planner import to_minutes
from project5.models import Goal, Resource

TODAY = dt.date(2026, 11, 18)  # a Wednesday
MONDAY = TODAY - dt.timedelta(days=TODAY.weekday())


def guitar_goal(weeks=6):
    return Goal("Guitar", "Play 5 songs on guitar", "Beginner", MONDAY.isoformat(),
                (MONDAY + dt.timedelta(weeks=weeks, days=-1)).isoformat())


# ---------- web research ----------

class FakeSearch:
    """Answers the search agent with fixed JSON and counts the calls."""

    def __init__(self, items):
        self.items, self.calls = items, []
        self.responses = self

    async def create(self, **kwargs):
        self.calls.append(kwargs)
        return NS(output_text=json.dumps({"resources": self.items}))


def item(url, title="Guide", kind="Video", source="Site"):
    return {"title": title, "url": url, "kind": kind, "source": source, "why": "Helps with chord changes."}


def web(handler):
    return httpx.AsyncClient(transport=httpx.MockTransport(handler), follow_redirects=False)


def site(request: httpx.Request) -> httpx.Response:
    if request.url.host == "dead.example":
        return httpx.Response(404)
    if request.url.host == "nohead.example" and request.method == "HEAD":
        return httpx.Response(405)
    return httpx.Response(200)


def public_only(monkeypatch):
    monkeypatch.setattr(web_research, "public_host", lambda url: "internal" not in url)


def test_link_checker_keeps_only_working_public_https_links(monkeypatch):
    public_only(monkeypatch)
    items = [
        item("https://good.example/a", "Good"),
        item("https://good.example/a/", "Same page again"),
        item("http://plain.example/", "Not https"),
        item("https://dead.example/", "Dead"),
        item("https://internal.example/admin", "Private network"),
        item("https://nohead.example/", "Refuses HEAD", kind="Course"),
        item("not a link"),
    ]

    async def go():
        async with web(site) as http:
            return await web_research.check_links(items, http)

    kept = asyncio.run(go())
    assert [r.title for r in kept] == ["Good", "Refuses HEAD"]
    assert kept[1].kind == "Article"  # unknown kinds become Article
    assert kept[0].url == "https://good.example/a" and kept[0].note


def test_link_checker_keeps_at_most_five(monkeypatch):
    public_only(monkeypatch)
    items = [item(f"https://good.example/{n}", f"Guide {n}") for n in range(9)]

    async def go():
        async with web(site) as http:
            return await web_research.check_links(items, http)

    assert len(asyncio.run(go())) == web_research.MAX_RESULTS


def test_search_results_are_checked_and_cached(monkeypatch):
    public_only(monkeypatch)
    model = FakeSearch([item("https://good.example/x", "Chord drill"), item("https://dead.example/", "Gone")])

    async def go():
        async with web(site) as http:
            first = await web_research.find(guitar_goal(), "en", api=model, http=http)
            second = await web_research.find(guitar_goal(), "en", api=model, http=http)
            return first, second

    first, second = asyncio.run(go())
    assert [r.title for r in first.resources] == ["Chord drill"] and first.proposed == 2 and not first.cached
    assert second.cached and second.resources == first.resources
    assert len(model.calls) == 1  # the second answer came from the database
    assert model.calls[0]["tools"] == [{"type": "web_search"}]
    assert model.calls[0]["text"]["format"]["type"] == "json_schema"


def test_no_key_means_the_built_in_list(monkeypatch):
    monkeypatch.setattr(llm, "enabled", lambda: False)
    found = asyncio.run(web_research.find(guitar_goal()))
    assert found.resources == [] and found.reason == "no API key"


def test_web_results_replace_the_built_in_list_in_the_plan(monkeypatch):
    links = [Resource("Chord changes in 10 minutes", "Video", "JustinGuitar", url="https://good.example/v",
                      note="Short daily drill.")]

    async def fake_find(goal, lang="en", api=None, http=None):
        return web_research.Found(links, proposed=4)

    monkeypatch.setattr(web_research, "find", fake_find)
    result = asyncio.run(plan_goal(seed.profile(), guitar_goal(), seed.members(), TODAY, use_ai=False, web=True))
    assert result.ok and result.plan.resources == links
    checker = [s for s in result.steps if s.role == "Checker"]
    assert checker and "kept 1" in checker[0].summary and "dropped 3" in checker[0].summary


# ---------- plan health ----------

def fresh_plan():
    profile, goal = seed.profile(), guitar_goal()
    plan = make_plan(profile, goal, seed.members(), TODAY).plan
    for s in plan.sessions:  # the earlier days of this week went well
        if s.date < TODAY.isoformat():
            s.status = "done"
    return profile, goal, plan.sessions


def kinds(profile, goal, sessions, busy=None, events=None):
    return [i.kind for i in health.check(profile, goal, sessions, TODAY, busy, events)]


def next_planned(sessions):
    return next(s for s in sessions if s.status == "planned" and s.date >= TODAY.isoformat())


def test_a_fresh_plan_is_healthy():
    profile, goal, sessions = fresh_plan()
    assert kinds(profile, goal, sessions) == []
    assert health.fix_all(profile, goal, sessions, TODAY) == 0


def test_sessions_outside_free_time_are_moved_back_in():
    profile, goal, sessions = fresh_plan()
    moved_day = profile.free_slots[0].day
    profile = dataclasses.replace(profile, free_slots=[s for s in profile.free_slots if s.day != moved_day])
    assert "outside_free" in kinds(profile, goal, sessions)
    assert health.fix("outside_free", profile, goal, sessions, TODAY) > 0
    assert "outside_free" not in kinds(profile, goal, sessions)


def test_calendar_clash_is_found_and_fixed():
    profile, goal, sessions = fresh_plan()
    target = next_planned(sessions)
    start = to_minutes(target.start)
    busy = {target.date: [(start, start + target.minutes)]}
    issue = health.check(profile, goal, sessions, TODAY, busy)[0]
    assert issue.kind == "calendar" and issue.severity == "high" and target.id in issue.session_ids
    assert health.fix("calendar", profile, goal, sessions, TODAY, busy) == 1
    assert "calendar" not in kinds(profile, goal, sessions, busy)


def test_two_sessions_on_one_day_are_spread_out():
    profile, goal, sessions = fresh_plan()
    first = next_planned(sessions)
    sessions.append(dataclasses.replace(first, id="x01"))
    assert "double_booked" in kinds(profile, goal, sessions)
    assert health.fix("double_booked", profile, goal, sessions, TODAY) == 1
    assert "double_booked" not in kinds(profile, goal, sessions)


def test_past_sessions_left_open_are_cleared():
    profile, goal, sessions = fresh_plan()
    past = next(s for s in sessions if s.date < TODAY.isoformat())
    past.status = "planned"
    issue = next(i for i in health.check(profile, goal, sessions, TODAY) if i.kind == "left_open")
    assert issue.session_ids == [past.id]
    health.fix("left_open", profile, goal, sessions, TODAY)
    assert past.status == "skipped"


def test_behind_pace_books_a_catch_up_session():
    profile, goal, sessions = fresh_plan()
    later = TODAY + dt.timedelta(days=14)
    for s in sessions:  # pretend two weeks passed with most sessions skipped
        if s.date < later.isoformat():
            s.status = "skipped"
    for s in [s for s in sessions if s.date < later.isoformat()][:1]:
        s.status = "done"
    issue = next(i for i in health.check(profile, goal, sessions, later) if i.kind == "behind_pace")
    assert issue.values["percent"] < 60
    before = len(sessions)
    assert health.fix("behind_pace", profile, goal, sessions, later) == 1
    extra = sessions[[s.id for s in sessions].index("x01")]
    assert len(sessions) == before + 1 and extra.status == "planned" and extra.date >= later.isoformat()
    assert "behind_pace" not in [i.kind for i in health.check(profile, goal, sessions, later)]


def test_sessions_at_times_you_skip_move_to_better_ones():
    profile, goal, sessions = fresh_plan()
    target = next_planned(sessions)
    weekday, hour = dt.date.fromisoformat(target.date).weekday(), to_minutes(target.start) // 60
    events = [Event("skip", weekday, hour)] * 4
    for slot_day in range(7):  # every other day is reliable
        if slot_day != weekday:
            events += [Event("done", slot_day, h) for h in (8, 13, 19)] * 2
    assert "slipping" in kinds(profile, goal, sessions, events=events)
    assert health.fix("slipping", profile, goal, sessions, TODAY, events=events) >= 1
    assert "slipping" not in kinds(profile, goal, sessions, events=events)


def test_a_much_heavier_week_is_lightened():
    profile, goal, sessions = fresh_plan()
    week = next_planned(sessions).week
    for s in sessions:
        if s.week == week and s.status == "planned":
            s.minutes += 60
    assert "heavy_week" in kinds(profile, goal, sessions)
    assert health.fix("heavy_week", profile, goal, sessions, TODAY) == 1


def test_research_uses_lighter_model_settings_than_chat(monkeypatch):
    monkeypatch.setenv("OPENAI_REASONING_EFFORT", "max")
    monkeypatch.setenv("OPENAI_REASONING_MODE", "pro")
    for name in ("RESEARCH_REASONING_EFFORT", "RESEARCH_REASONING_MODE"):
        monkeypatch.delenv(name, raising=False)
    assert llm.request_options("research")["reasoning"] == {"effort": "medium", "mode": "standard"}
    assert llm.request_options()["reasoning"] == {"effort": "max", "mode": "pro"}
    monkeypatch.setenv("OPENAI_REASONING_MODE", "")  # a model without modes gets none
    assert llm.request_options("research")["reasoning"] == {"effort": "medium"}
    monkeypatch.setenv("RESEARCH_REASONING_EFFORT", "low")
    assert llm.request_options("research")["reasoning"] == {"effort": "low"}
