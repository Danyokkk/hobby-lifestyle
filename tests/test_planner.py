"""Tests for the local plan generator and its helpers. No web server needed:
run with `pytest` from the repo root."""

import datetime as dt

from project5 import seed
from project5.agents import make_plan, validate_goal
from project5.agents.connector import suggest_people
from project5.agents.planner import DAYS, open_slots, to_minutes
from project5.models import FreeSlot, Goal, Profile

TODAY = dt.date(2026, 11, 14)  # a Saturday


def guitar_goal(weeks=8, level="Beginner", hobby="Guitar"):
    start = TODAY - dt.timedelta(days=TODAY.weekday())
    return Goal(hobby, "Play 5 songs on guitar", level, start.isoformat(),
                (start + dt.timedelta(weeks=weeks, days=-1)).isoformat())


def test_same_input_gives_same_plan():
    a = make_plan(seed.profile(), guitar_goal(), seed.members(), TODAY)
    b = make_plan(seed.profile(), guitar_goal(), seed.members(), TODAY)
    assert a.ok and b.ok
    assert a.plan == b.plan


def test_sessions_sit_inside_free_slots():
    profile = seed.profile()
    result = make_plan(profile, guitar_goal(), seed.members(), TODAY)
    for session in result.plan.sessions:
        day = DAYS[dt.date.fromisoformat(session.date).weekday()]
        fits = [
            s for s in profile.free_slots
            if s.day == day
            and to_minutes(s.start) <= to_minutes(session.start)
            and to_minutes(session.start) + session.minutes <= to_minutes(s.end)
        ]
        assert fits, f"{session.date} {session.start} is outside free time"


def test_one_milestone_per_week_ending_on_the_goal():
    result = make_plan(seed.profile(), guitar_goal(weeks=8), seed.members(), TODAY)
    assert result.plan.weeks == 8
    assert [m.week for m in result.plan.milestones] == list(range(1, 9))
    assert result.plan.milestones[-1].title == "Play all songs start to finish"


def test_three_helpers_report_in_order():
    result = make_plan(seed.profile(), guitar_goal(), seed.members(), TODAY)
    assert [s.role for s in result.steps] == ["Researcher", "Planner", "Connector"]


def test_running_never_on_back_to_back_days():
    result = make_plan(seed.profile(), guitar_goal(hobby="Running"), seed.members(), TODAY)
    week1 = sorted(dt.date.fromisoformat(s.date) for s in result.plan.sessions if s.week == 1)
    gaps = [(b - a).days for a, b in zip(week1, week1[1:], strict=False)]
    assert all(gap >= 2 for gap in gaps)


def test_no_free_time_is_a_readable_error():
    profile = Profile("Test", "Moderate", 45, [], [])
    result = make_plan(profile, guitar_goal(), [], TODAY)
    assert not result.ok
    assert "free time slot" in result.error


def test_deadline_too_close_is_rejected():
    goal = guitar_goal()
    goal.deadline = (TODAY + dt.timedelta(days=3)).isoformat()
    result = make_plan(seed.profile(), goal, [], TODAY)
    assert not result.ok and "week" in result.error


def test_short_slot_limits_session_length():
    profile = Profile("Test", "Moderate", 60, [], [FreeSlot("a", "Tue", "07:00", "07:25")])
    result = make_plan(profile, guitar_goal(), [], TODAY)
    assert {s.minutes for s in result.plan.sessions} == {25}


def test_open_slots_skip_taken_days():
    plan = seed.plan(TODAY)
    options = open_slots(seed.profile(), plan.sessions, TODAY, days=7)
    taken = {s.date for s in plan.sessions}
    assert options and all(date not in taken for date, _, _ in options)


def test_connector_matches_hobby_and_close_level():
    people = suggest_people("Guitar", "Beginner", seed.members())
    assert people
    assert all(p.hobby == "Guitar" and p.level in ("Beginner", "Intermediate") for p in people)


def test_seeded_goal_is_in_week_3_of_8():
    plan = seed.plan(TODAY)
    start = dt.date.fromisoformat(plan.goal.start_date)
    assert plan.weeks == 8
    assert (TODAY - start).days // 7 + 1 == 3
    assert any(s.status == "skipped" for s in plan.sessions)  # history is not perfect


def test_a_goal_needs_a_hobby_the_person_picked():
    """New accounts start with no hobby: building a plan without choosing one is refused."""
    today = dt.date(2026, 11, 28)
    deadline = (today + dt.timedelta(weeks=8)).isoformat()
    assert validate_goal(Goal("", "Play 5 songs", "Beginner", "", deadline), today) == "Pick a hobby first."
    assert validate_goal(Goal("Guitar", "Play 5 songs", "Beginner", "", deadline), today) == ""


def test_a_goal_needs_a_level_and_a_deadline_the_person_picked():
    today = dt.date(2026, 11, 28)
    deadline = (today + dt.timedelta(weeks=8)).isoformat()
    assert validate_goal(Goal("Guitar", "Play 5 songs", "", "", deadline), today) == "Pick your level."
    assert validate_goal(Goal("Guitar", "Play 5 songs", "Beginner", "", ""), today) == "Pick a deadline date."


def test_hobby_names_are_cleaned_and_ours_are_recognised():
    from project5.models import clean_hobby

    assert clean_hobby("  pottery   ") == "Pottery"
    assert clean_hobby("GUITAR") == "Guitar"  # one of ours, whatever the case
    assert clean_hobby("Гончарное дело") == "Гончарное дело"
    assert clean_hobby("Rock & roll") == "Rock & roll"
    assert clean_hobby("") == clean_hobby("123") == clean_hobby("<b>x</b>") == clean_hobby("x" * 40) == ""


def test_your_own_hobby_gets_a_full_plan_with_working_links():
    """A hobby that is not in the catalog still gets milestones, sessions and real search links."""
    result = make_plan(seed.profile(), guitar_goal(hobby="Pottery"), seed.members(), TODAY)
    assert result.ok and result.plan is not None
    assert result.plan.sessions and len(result.plan.milestones) == result.plan.weeks
    assert all(r.url.startswith("https://") and "Pottery" in r.url for r in result.plan.resources)
    assert not any("chord" in s.title.lower() for s in result.plan.sessions)  # not the guitar path


def test_a_badly_named_hobby_is_refused():
    deadline = (TODAY + dt.timedelta(weeks=8)).isoformat()
    assert validate_goal(Goal("<b>", "Make a bowl", "Beginner", "", deadline), TODAY) == \
        "Name your hobby with letters, up to 32 characters."
