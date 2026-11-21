"""Streak freezes, admin rules, habits and Google Calendar (both ways)."""

import datetime as dt

from project5 import rules, seed
from project5.agents import habits, streak
from project5.agents.adjust import fit_around_busy
from project5.agents.calendar import busy_from_ics, clashes, free_part, plan_ics, read_feed, subscribe_links, \
    write_feed
from project5.agents.planner import open_slots

SAT = dt.date(2026, 11, 21)  # a Saturday


def iso(*offsets):
    return {(SAT - dt.timedelta(days=n)).isoformat() for n in offsets}


# ---------- the streak ----------

def test_today_open_does_not_break_the_streak():
    info = streak.compute(iso(1, 2, 3), SAT, 2)
    assert info.count == 3 and not info.today_done
    assert info.days[SAT.isoformat()] == streak.PENDING


def test_doing_something_today_adds_one():
    assert streak.compute(iso(0, 1, 2), SAT, 2).count == 3


def test_a_freeze_covers_a_missed_day_but_adds_nothing():
    info = streak.compute(iso(1, 3, 4), SAT, 2)  # Thursday missed
    assert info.count == 3
    assert info.days[(SAT - dt.timedelta(days=2)).isoformat()] == streak.FROZEN
    assert info.freezes_left == 1 and not info.frozen_recently


def test_no_freezes_left_ends_the_streak():
    # Mon..Sat week: Tue, Wed, Thu missed with only 2 freezes.
    info = streak.compute(iso(5, 1), SAT, 2)
    assert info.count == 1
    assert streak.MISSED in info.days.values()


def test_freezes_refill_every_monday_and_do_not_pile_up():
    # Missed Sun 15 and Sat 14 (last week, uses 2), Mon 16 got a fresh set.
    days = iso(*range(1, 7)) | iso(9, 10, 11, 12)
    info = streak.compute(days, SAT, 2)
    assert info.freezes_left == 2
    assert info.count == 10


def test_without_freezes_one_missed_day_resets():
    assert streak.daily_streak(iso(0, 2, 3), SAT) == 1


def test_week_and_month_cells():
    info = streak.compute(iso(1, 2), SAT, 2)
    week = streak.week(info, SAT)
    assert len(week) == 7 and week[5] == (SAT.isoformat(), streak.PENDING) and week[6][1] == streak.FUTURE
    cells = streak.month(info, 2026, 11, SAT)
    assert cells[:6] == [("", "")] * 6  # 1 Nov 2026 is a Sunday
    assert len([c for c in cells if c[0]]) == 30


def test_seeded_history_shows_frozen_days_and_a_long_streak():
    plan = seed.plan(SAT)
    active = ({s.date for s in plan.sessions if s.status == "done"} | set(seed.practice_days(plan.sessions, SAT))
              | set(seed.history_days(plan.goal, SAT)))
    info = streak.compute(active, SAT, 2)
    assert info.count > 60
    assert streak.FROZEN in info.days.values()


# ---------- admin rules ----------

def test_rules_save_load_and_clamp(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    assert rules.load() == rules.Rules()
    saved = rules.save(rules.Rules(session_points=20, freezes_per_week=99, minutes_per_bonus=0))
    assert saved.freezes_per_week == 7 and saved.minutes_per_bonus == 1
    assert rules.load().session_points == 20
    (tmp_path / "rules.json").write_text("not json")
    assert rules.load() == rules.Rules()


def test_points_and_levels_follow_the_rules():
    r = rules.Rules(session_points=10, minutes_per_bonus=5, level_points=500)
    assert rules.session_points(45, r) == 19
    assert rules.level(1240, r) == (3, 240, 500)


# ---------- habits ----------

def test_habits_learn_reliable_times():
    events = [habits.Event("done", 0, 19, 45)] * 4 + [habits.Event("skip", 1, 7, 40)] * 3
    assert habits.follow_through(events, 0, 19) > 0.8
    assert habits.follow_through(events, 1, 7) < 0.3
    assert habits.follow_through([], 3, 12) == 0.5
    text = [template for template, _ in habits.findings(events)]
    assert "You finish {rate}% of your sessions." in text
    assert "{day} sessions get skipped or moved most often." in text


def test_habits_round_trip_and_survive_junk():
    events, notes = habits.load(habits.dump([habits.Event("done", 2, 18, 30)], ["Prefers mornings"]))
    assert events[0].weekday == 2 and notes == ["Prefers mornings"]
    assert habits.load("{broken") == ([], [])


# ---------- Google Calendar ----------

ICS = """BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:a
DTSTART:20261123T183000
DTEND:20261123T200000
SUMMARY:Team dinner
END:VEVENT
BEGIN:VEVENT
UID:b
DTSTART:20261124T070000
DTEND:20261124T073000
RRULE:FREQ=WEEKLY;COUNT=3
SUMMARY:Gym
END:VEVENT
BEGIN:VEVENT
UID:c
DTSTART;VALUE=DATE:20261125
DTEND;VALUE=DATE:20261126
SUMMARY:Holiday (all day, does not block)
END:VEVENT
BEGIN:VEVENT
UID:d
DTSTART:20261126T200000
DTEND:20261126T210000
TRANSP:TRANSPARENT
SUMMARY:Free time marker
END:VEVENT
END:VCALENDAR
"""


def test_busy_times_from_the_users_calendar():
    busy = busy_from_ics(ICS, dt.date(2026, 11, 23), 28)
    assert busy["2026-11-23"] == [(18 * 60 + 30, 20 * 60)]
    assert busy["2026-11-24"] == [(7 * 60, 7 * 60 + 30)] and "2026-12-01" in busy  # weekly repeat
    assert "2026-11-25" not in busy and "2026-11-26" not in busy


def test_free_part_and_clashes():
    busy = {"2026-11-23": [(18 * 60 + 30, 19 * 60)]}
    assert free_part("2026-11-23", 18 * 60, 20 * 60, busy, 15) == (19 * 60, 20 * 60)
    assert clashes("2026-11-23", 18 * 60 + 45, 30, busy)
    assert not clashes("2026-11-23", 19 * 60, 30, busy)


def test_sessions_move_out_of_busy_times():
    profile = seed.profile()
    plan = seed.plan(SAT)
    monday = "2026-11-23"
    target = next(s for s in plan.sessions if s.date == monday)
    busy = {monday: [(0, 24 * 60)]}
    changes = fit_around_busy(profile, plan.sessions, busy, SAT)
    assert [c.session_id for c in changes] == [target.id]
    assert target.date != monday and target.status == "planned"
    assert all(not clashes(s.date, int(s.start[:2]) * 60 + int(s.start[3:]), s.minutes, busy)
               for s in plan.sessions if s.status == "planned")


def test_open_slots_skip_busy_days():
    profile = seed.profile()
    busy = {"2026-11-23": [(0, 24 * 60)]}
    days = {d for d, _, _ in open_slots(profile, [], dt.date(2026, 11, 23), 7, busy=busy)}
    assert "2026-11-23" not in days


def test_live_feed_is_stored_and_subscribable(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    token = "abcdefghijklmnopqrstuv"
    ics = plan_ics([{"id": "s1", "uid": "g-s1", "title": "Chords", "details": "", "date": "2026-11-23",
                     "start": "18:30", "minutes": 45, "reminder": True}], "Hobby Lifestyle", live=True)
    write_feed(token, ics)
    feed = read_feed(token)
    assert "X-WR-CALNAME:Hobby Lifestyle" in feed and "REFRESH-INTERVAL" in feed and "UID:g-s1@" in feed
    assert read_feed("../etc/passwd") is None
    links = subscribe_links(f"https://example.org/calendar/{token}.ics")
    assert links["webcal"].startswith("webcal://example.org/")
    assert "calendar.google.com" in links["google"] and "cid=webcal" in links["google"]


def test_calendar_fetch_refuses_private_addresses():
    from project5.agents.calendar import looks_like_ical_url, public_host

    assert not public_host("https://localhost/cal.ics")
    assert not public_host("https://127.0.0.1/cal.ics")
    assert not public_host("https://169.254.169.254/latest/meta-data")
    assert not public_host("http://example.org/cal.ics")  # https only
    assert not looks_like_ical_url("http://example.org/cal.ics")
    assert looks_like_ical_url("webcal://calendar.google.com/calendar/ical/x/basic.ics")


# ---------- shared profiles ----------

def test_shared_leaderboard_counts_freezes_and_history(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    from project5.state import app

    monkeypatch.setattr(app, "_STORE_READY", False)
    monkeypatch.setattr(app, "_ACCOUNTS", {})
    monkeypatch.setattr(app, "_MEMBERS", {})
    app._ensure_store(SAT)
    me = app._ACCOUNTS["u0"]
    assert me.history_days and app._MEMBERS["u0"].streak > 60
    rules.save(rules.Rules(practice_points=100))
    app._sync_member(me, SAT)
    assert app._MEMBERS["u0"].points > 100 * len(me.practice_days)


def test_chat_store_is_shared_with_the_community_page(monkeypatch):
    from project5.state import app, community

    monkeypatch.setattr(app, "_STORE_READY", False)
    app._ensure_store(SAT)
    assert community._MESSAGES is app._MESSAGES and len(app._MESSAGES) > 0
    assert community._ROOMS is app._ROOMS and len(app._ROOMS) > 0
