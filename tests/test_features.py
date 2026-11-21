"""Daily streak, Google Calendar export and one Hobby Assistant turn (with a fake model)."""

import asyncio
import datetime as dt
from types import SimpleNamespace as NS
from urllib.parse import parse_qs, urlparse

from project5.agents import llm
from project5.agents.calendar import google_link, plan_ics
from project5.agents.streak import daily_streak

TODAY = dt.date(2026, 11, 14)


def days(*offsets: int) -> set[str]:
    return {(TODAY - dt.timedelta(days=n)).isoformat() for n in offsets}


# ---------- daily streak ----------

def test_streak_counts_today():
    assert daily_streak(days(0, 1, 2), TODAY) == 3


def test_streak_waits_for_today():
    # Nothing done yet today: yesterday's run still shows.
    assert daily_streak(days(1, 2), TODAY) == 2


def test_missed_day_breaks_streak():
    assert daily_streak(days(0, 2, 3), TODAY) == 1
    assert daily_streak(days(2, 3), TODAY) == 0


# ---------- Google Calendar ----------

def test_google_link():
    url = google_link("Guitar: chords", "Practise G, C, D", "2026-11-14", "18:30", 45)
    query = parse_qs(urlparse(url).query)
    assert url.startswith("https://calendar.google.com/calendar/render?")
    assert query["action"] == ["TEMPLATE"]
    assert query["text"] == ["Guitar: chords"]
    assert query["dates"] == ["20261114T183000/20261114T191500"]


def test_plan_ics():
    events = [
        {"id": "s1", "title": "Run; easy, 5 km", "details": "Warm up\nthen go", "date": "2026-11-14",
         "start": "07:00", "minutes": 30, "reminder": True},
        {"id": "s2", "title": "Long " + "x" * 120, "details": "", "date": "2026-11-15",
         "start": "23:45", "minutes": 30, "reminder": False},
    ]
    text = plan_ics(events, "Hobby Lifestyle", now=dt.datetime(2026, 11, 14, tzinfo=dt.timezone.utc))
    lines = text.split("\r\n")
    assert text.endswith("\r\n")
    assert lines[0] == "BEGIN:VCALENDAR" and "END:VCALENDAR" in lines
    assert text.count("BEGIN:VEVENT") == 2
    assert text.count("BEGIN:VALARM") == 1  # only the session with a reminder
    assert "SUMMARY:Run\\; easy\\, 5 km" in text
    assert "DESCRIPTION:Warm up\\nthen go" in text
    assert "DTEND:20261116T001500" in text  # crosses midnight
    assert all(len(line.encode()) <= 75 for line in lines)


# ---------- Hobby Assistant turn ----------

class FakeStream:
    def __init__(self, events):
        self.events = events

    def __aiter__(self):
        return self._gen()

    async def _gen(self):
        for event in self.events:
            yield event


class FakeAPI:
    """First reply asks for a tool, second reply is text."""

    def __init__(self):
        self.calls = []
        self.responses = self

    async def create(self, **kwargs):
        self.calls.append(kwargs)
        if len(self.calls) == 1:
            call = NS(type="function_call", name="complete_daily_practice", arguments="{}", call_id="c1")
            return FakeStream([NS(type="response.completed", response=NS(id="r1", output=[call]))])
        return FakeStream([
            NS(type="response.output_text.delta", delta="Nice "),
            NS(type="response.output_text.delta", delta="work!"),
            NS(type="response.completed", response=NS(id="r2", output=[])),
        ])


def test_run_turn_calls_tools_then_streams():
    api = FakeAPI()
    used, text = [], []

    async def call_tool(name, args):
        used.append(name)
        return "Daily practice done."

    async def on_delta(delta):
        text.append(delta)

    new_id = asyncio.run(llm.run_turn("I practised", "context", "en", "", call_tool, on_delta, api=api))
    assert new_id == "r2"
    assert used == ["complete_daily_practice"]
    assert "".join(text) == "Nice work!"
    assert api.calls[1]["previous_response_id"] == "r1"
    assert api.calls[1]["input"] == [{"type": "function_call_output", "call_id": "c1",
                                       "output": "Daily practice done."}]


def test_empty_base_url_uses_openai(monkeypatch):
    # An empty OPENAI_BASE_URL= line in .env must not break the connection.
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setenv("OPENAI_BASE_URL", "")
    assert str(llm.client().base_url).startswith("https://api.openai.com/v1")


def test_planner_has_its_own_reasoning_settings(monkeypatch):
    monkeypatch.setenv("OPENAI_REASONING_EFFORT", "max")
    monkeypatch.setenv("OPENAI_REASONING_MODE", "pro")
    monkeypatch.setenv("PLANNER_REASONING_EFFORT", "high")
    monkeypatch.setenv("PLANNER_REASONING_MODE", "standard")
    assert llm.request_options()["reasoning"] == {"effort": "max", "mode": "pro"}  # chat
    assert llm.request_options("planner")["reasoning"] == {"effort": "high", "mode": "standard"}
