"""Google Calendar, both ways, against a fake Google (no network)."""

import asyncio
import datetime as dt
import json

import httpx
import pytest

from project5.agents import google_calendar as gcal
from project5.models import Session

TZ = "Europe/Kyiv"


def session(sid: str, date: str = "2026-11-24", start: str = "18:30", minutes: int = 45, status: str = "planned"):
    return Session(sid, 1, date, start, minutes, "Chord changes", "C to G, slowly", "", status)


class FakeGoogle:
    """Just enough of the Calendar API: one calendar, events by id, a sync token."""

    def __init__(self):
        self.events: dict[str, dict] = {}
        self.calendars: set[str] = set()
        self.calls: list[str] = []
        self.changed: list[str] = []  # event ids changed "by the user" since the last pull

    def __call__(self, request: httpx.Request) -> httpx.Response:
        path, method = request.url.path.removeprefix("/calendar/v3"), request.method
        self.calls.append(f"{method} {path}")
        body = json.loads(request.content) if request.content else {}
        if path == "/calendars" and method == "POST":
            self.calendars.add("cal1")
            return httpx.Response(200, json={"id": "cal1", **body})
        if path.startswith("/calendars/") and path.count("/") == 2:
            return httpx.Response(200 if path.split("/")[2] in self.calendars else 404, json={})
        if path == "/calendars/cal1/events" and method == "GET":
            if "syncToken" in request.url.params:
                items = [self.events[e] for e in self.changed]
            else:
                items = list(self.events.values())
            self.changed = []
            return httpx.Response(200, json={"items": items, "nextSyncToken": "tok"})
        if path == "/calendars/cal1/events" and method == "POST":
            self.events[body["id"]] = body
            return httpx.Response(200, json=body)
        if path.startswith("/calendars/cal1/events/"):
            event_id = path.rsplit("/", 1)[1]
            if method == "PUT":
                if event_id not in self.events:
                    return httpx.Response(404, json={})
                self.events[event_id] = {**body, "id": event_id}
                return httpx.Response(200, json=body)
            if method == "DELETE":
                self.events.pop(event_id, None)
                return httpx.Response(204)
        if path == "/freeBusy":
            return httpx.Response(200, json={"calendars": {"primary": {"busy": [
                {"start": "2026-11-24T16:00:00Z", "end": "2026-11-24T17:30:00Z"}]}}})
        return httpx.Response(400, json={})


def run(coro):
    return asyncio.run(coro)


async def with_google(fake, work):
    async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as http:
        return await work(http)


def wanted(user: str, sessions: list[Session]) -> dict[str, gcal.Wanted]:
    return {s.id: gcal.Wanted(gcal.event_body(s, s.title, s.detail, TZ, "Done"), s.date, gcal.event_id(user, s.id))
            for s in sessions if s.status != "skipped"}


def test_event_ids_are_stable_and_allowed_by_google():
    first = gcal.event_id("u1", "s001")
    assert first == gcal.event_id("u1", "s001") != gcal.event_id("u2", "s001")
    assert 5 <= len(first) <= 1024 and set(first) <= set("abcdefghijklmnopqrstuv0123456789")


def test_event_body_keeps_local_time_and_reminders():
    body = gcal.event_body(session("s1"), "Chord changes", "C to G", TZ, "Done")
    assert body["start"] == {"dateTime": "2026-11-24T18:30:00", "timeZone": TZ}
    assert body["end"]["dateTime"] == "2026-11-24T19:15:00"
    assert body["reminders"]["overrides"] == [{"method": "popup", "minutes": 15}]
    assert body["extendedProperties"]["private"]["hl_session"] == "s1"
    done = gcal.event_body(session("s1", status="done"), "Chord changes", "", TZ, "Done")
    assert done["summary"] == "Done: Chord changes" and done["reminders"]["overrides"] == []


def test_the_app_makes_its_own_calendar_once_and_again_if_deleted():
    fake = FakeGoogle()
    calendar_id, made = run(with_google(fake, lambda http: gcal.ensure_calendar(http, "t", "", TZ)))
    assert (calendar_id, made) == ("cal1", True)
    assert run(with_google(fake, lambda http: gcal.ensure_calendar(http, "t", "cal1", TZ))) == ("cal1", False)
    fake.calendars.clear()  # the user deleted it in Google Calendar
    assert run(with_google(fake, lambda http: gcal.ensure_calendar(http, "t", "cal1", TZ)))[1] is True


def test_push_creates_updates_skips_unchanged_and_deletes():
    fake = FakeGoogle()
    fake.calendars.add("cal1")
    plan = [session("s1"), session("s2", date="2026-11-26")]
    pushed, changed = run(with_google(fake, lambda http: gcal.push(http, "t", "cal1", wanted("u", plan), {},
                                                                     "2026-11-14")))
    assert changed == 2 and len(fake.events) == 2

    fake.calls.clear()
    pushed, changed = run(with_google(fake, lambda http: gcal.push(http, "t", "cal1", wanted("u", plan), pushed,
                                                                     "2026-11-14")))
    assert changed == 0 and fake.calls == []  # nothing changed: no requests at all

    plan[0].start = "19:00"
    plan[1].status = "skipped"
    pushed, changed = run(with_google(fake, lambda http: gcal.push(http, "t", "cal1", wanted("u", plan), pushed,
                                                                     "2026-11-14")))
    assert changed == 2 and set(pushed) == {"s1"}
    assert fake.events[gcal.event_id("u", "s1")]["start"]["dateTime"] == "2026-11-24T19:00:00"
    assert gcal.event_id("u", "s2") not in fake.events


def test_old_history_is_left_alone_in_google():
    fake = FakeGoogle()
    fake.calendars.add("cal1")
    pushed = {"old": {"event": "hlold", "hash": "x", "date": "2026-10-01"}}
    pushed, changed = run(with_google(fake, lambda http: gcal.push(http, "t", "cal1", {}, pushed, "2026-11-14")))
    assert changed == 0 and pushed == {} and not any(c.startswith("DELETE") for c in fake.calls)


def test_changes_in_google_come_back_to_the_plan():
    fake = FakeGoogle()
    fake.calendars.add("cal1")
    plan = [session("s1"), session("s2", date="2026-11-26"), session("s3", date="2026-11-27")]
    pushed, _ = run(with_google(fake, lambda http: gcal.push(http, "t", "cal1", wanted("u", plan), {}, "2026-11-14")))
    changes, token = run(with_google(fake, lambda http: gcal.pull(http, "t", "cal1", "", TZ)))
    notes, pushed = gcal.apply_changes(plan, changes, pushed, shown_title=lambda s: s.title, done_label="Done",
                                       week_of=lambda d: 1)
    assert token == "tok" and notes == []  # our own events coming back change nothing

    # The user drags s1 to 20:00 (in Kyiv, sent back in UTC), deletes s2, renames s3 and adds an event.
    e1 = fake.events[gcal.event_id("u", "s1")]
    e1["start"] = {"dateTime": "2026-11-24T18:00:00Z"}
    e1["end"] = {"dateTime": "2026-11-24T19:00:00Z"}
    fake.events[gcal.event_id("u", "s2")]["status"] = "cancelled"
    fake.events[gcal.event_id("u", "s3")]["summary"] = "Fingerpicking"
    fake.events["abc123"] = {"id": "abc123", "status": "confirmed", "summary": "Jam with Igor",
                             "start": {"dateTime": "2026-11-28T12:00:00+02:00"},
                             "end": {"dateTime": "2026-11-28T13:30:00+02:00"}}
    fake.changed = [gcal.event_id("u", "s1"), gcal.event_id("u", "s2"), gcal.event_id("u", "s3"), "abc123"]
    changes, _ = run(with_google(fake, lambda http: gcal.pull(http, "t", "cal1", "tok", TZ)))
    notes, pushed = gcal.apply_changes(plan, changes, pushed, shown_title=lambda s: s.title, done_label="Done",
                                       week_of=lambda d: 2)
    by_id = {s.id: s for s in plan}
    assert (by_id["s1"].start, by_id["s1"].minutes) == ("20:00", 60)
    assert "s2" not in by_id and "s2" not in pushed  # deleted in Google: gone from the plan too
    assert by_id["s3"].title == "Fingerpicking"
    added = next(s for s in plan if s.title == "Jam with Igor")
    assert (added.date, added.start, added.minutes, added.week) == ("2026-11-28", "12:00", 90, 2)
    assert pushed[added.id]["event"] == "abc123"  # pushed back to the same event, not a copy
    assert sorted(notes) == ["added", "moved", "removed", "renamed"]


def test_a_finished_session_is_not_undone_from_google():
    plan = [session("s1", status="done")]
    change = gcal.Change("e1", "s1", cancelled=True)
    notes, _ = gcal.apply_changes(plan, [change], {}, shown_title=lambda s: s.title, done_label="Done",
                                  week_of=lambda d: 1)
    assert plan[0].status == "done" and notes == []


def test_busy_times_come_in_the_users_time_zone():
    fake = FakeGoogle()
    busy = run(with_google(fake, lambda http: gcal.busy(http, "t", dt.date(2026, 11, 23), 7, TZ)))
    assert busy == {"2026-11-24": [(18 * 60, 19 * 60 + 30)]}  # 16:00-17:30 UTC is 18:00-19:30 in Kyiv


def test_removed_access_is_reported(monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "client")
    monkeypatch.setenv("GOOGLE_CLIENT_SECRET", "secret")
    gcal.forget_token("u")

    def google(request):
        return httpx.Response(400, json={"error": "invalid_grant"})

    with pytest.raises(gcal.Revoked):
        run(with_google(google, lambda http: gcal.access_token("u", "r", http)))


def test_the_public_address_comes_from_public_url_then_render(monkeypatch):
    from project5 import auth

    monkeypatch.delenv("PUBLIC_URL", raising=False)
    monkeypatch.delenv("RENDER_EXTERNAL_URL", raising=False)
    assert auth.configured_url() == ""
    assert auth.public_url("http://localhost:8000") == "http://localhost:8000"
    monkeypatch.setenv("RENDER_EXTERNAL_URL", "https://hobby.onrender.com/")
    assert auth.public_url("http://localhost:8000") == "https://hobby.onrender.com"
    monkeypatch.setenv("PUBLIC_URL", "https://hobby.example.org")
    assert auth.configured_url() == "https://hobby.example.org"


def test_a_refused_calendar_carries_googles_reason():
    """The screen tells apart 'Calendar API is off' from 'try again', so the reason must come through."""
    def api_off(request: httpx.Request) -> httpx.Response:
        return httpx.Response(403, json={"error": {"code": 403, "status": "PERMISSION_DENIED",
                                                   "errors": [{"reason": "accessNotConfigured"}]}})

    with pytest.raises(gcal.CalendarError) as caught:
        run(with_google(api_off, lambda http: gcal.ensure_calendar(http, "t", "", TZ)))
    assert caught.value.reason == "accessNotConfigured" and "403" in str(caught.value)

    def odd(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, text="oops")

    with pytest.raises(gcal.CalendarError) as caught:
        run(with_google(odd, lambda http: gcal.ensure_calendar(http, "t", "", TZ)))
    assert caught.value.reason == ""


def test_a_session_skipped_in_the_app_is_not_removed_when_google_reports_its_event_gone():
    """Skipping in the app deletes the Google event; the pull that follows must not delete the session."""
    plan = [session("s1"), session("s2", status="skipped"), session("s3", status="done")]
    pushed = {"s1": {"event": "e1", "hash": "", "date": "2026-11-24"}}
    changes = [gcal.Change("e2", "s2", True), gcal.Change("e3", "s3", True)]
    notes, _ = gcal.apply_changes(plan, changes, pushed, shown_title=lambda s: s.title, done_label="Done",
                                  week_of=lambda d: 1)
    assert [s.id for s in plan] == ["s1", "s2", "s3"] and notes == []
