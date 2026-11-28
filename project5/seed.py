"""Starting data, so the app is useful the moment it opens.

The active goal always sits in week 3 of 8: it started on the Monday two
weeks before today. Past sessions get a realistic, uneven history (a couple
skipped, the rest done) instead of a perfect record.
"""

from __future__ import annotations

import datetime as dt

from project5.agents import make_plan
from project5.agents.habits import Event, dump
from project5.agents.planner import monday_of
from project5.models import ChatMessage, ChatRoom, FreeSlot, Goal, Member, Plan, Profile, Session
from project5.store import to_json

ME = "Danylo"

# Points you earned before this goal (an earlier drawing goal, older sessions).
EARLIER_POINTS = 412


def profile() -> Profile:
    return Profile(
        name=ME,
        fitness="Moderate",
        session_minutes=45,
        skills=["Open chords G, C, D", "Reading chord charts", "Basic sketching"],
        free_slots=[
            FreeSlot("f1", "Mon", "18:30", "19:30"),
            FreeSlot("f2", "Tue", "07:00", "07:40"),
            FreeSlot("f3", "Wed", "19:00", "20:00"),
            FreeSlot("f4", "Thu", "20:15", "21:00"),
            FreeSlot("f5", "Sat", "10:00", "12:00"),
            FreeSlot("f6", "Sun", "17:30", "18:30"),
        ],
    )


def goal(today: dt.date) -> Goal:
    start = monday_of(today) - dt.timedelta(weeks=2)
    return Goal(
        hobby="Guitar",
        target="Play 5 songs on guitar",
        level="Beginner",
        start_date=start.isoformat(),
        deadline=(start + dt.timedelta(weeks=8, days=-1)).isoformat(),
    )


def members() -> list[Member]:
    """Other people. Uneven numbers on purpose: real scores are messy."""
    return [
        Member("u1", "Sasha", "SM", "Guitar", "Beginner", 1137, 9, "Kirov"),
        Member("u2", "Igor", "IV", "Guitar", "Beginner", 862, 4, "Hobart"),
        Member("u3", "Marta", "MK", "Guitar", "Intermediate", 1490, 17, "Warsaw"),
        Member("u4", "Oleh", "OP", "Guitar", "Beginner", 403, 2, "Odesa"),
        Member("u5", "Lina", "LS", "Guitar", "Advanced", 2216, 31, "Vilnius"),
        Member("u6", "Tomas", "TR", "Running", "Intermediate", 1873, 12, "Riga"),
        Member("u7", "Iryna", "IH", "Running", "Beginner", 691, 6, "Kharkiv"),
        Member("u8", "Petro", "PD", "Chess", "Intermediate", 1322, 8, "Paphos"),
        Member("u9", "Nadia", "NB", "Chess", "Beginner", 257, 1, "Zurich"),
        Member("u10", "Ruta", "RJ", "Drawing", "Beginner", 548, 5, "Kaunas"),
        Member("u11", "Andrii", "AT", "Drawing", "Intermediate", 1064, 11, "Nicosia", False),
        Member("u12", "Kateryna", "KZ", "Guitar", "Beginner", 978, 7, "London"),
    ]


def plan(today: dt.date) -> Plan:
    """The active guitar plan, with history filled in up to yesterday."""
    result = make_plan(profile(), goal(today), members(), today)
    assert result.plan is not None, result.error
    past = [s for s in result.plan.sessions if s.date < today.isoformat()]
    for n, session in enumerate(past):
        # Skip the 3rd and the 8th session; everything else was done.
        session.status = "skipped" if n in (2, 7) else "done"
        session.reminder = False
    return result.plan


def practice_days(sessions: list[Session], today: dt.date) -> list[str]:
    """Days the 10-minute daily practice was done: most rest days since the
    goal started, but not every one (and never today, so there is something
    left to do)."""
    session_days = {s.date for s in sessions}
    start = min((dt.date.fromisoformat(s.date) for s in sessions), default=today)
    days = []
    day = start
    n = 0
    while day < today:
        iso = day.isoformat()
        if iso not in session_days:
            n += 1
            if n % 4 != 2:  # one rest day in four was simply missed
                days.append(iso)
        day += dt.timedelta(days=1)
    return days


def history_days(goal: Goal, today: dt.date) -> list[str]:
    """Active days before this goal started (an earlier drawing goal), so the
    streak calendar has a few months of history. Roughly one day in nine was
    missed and covered by a streak freeze; never two in the same week."""
    start = dt.date.fromisoformat(goal.start_date)
    first = start - dt.timedelta(days=75)
    days, day, n = [], first, 0
    while day < start:
        n += 1
        if n % 9 != 0:
            days.append(day.isoformat())
        day += dt.timedelta(days=1)
    return days


def habit_events(sessions: list[Session]) -> list[Event]:
    """What the app has learned so far, from the sessions already done or skipped."""
    events = []
    for s in sessions:
        if s.status in ("done", "skipped"):
            when = dt.date.fromisoformat(s.date)
            events.append(Event("done" if s.status == "done" else "skip", when.weekday(),
                                int(s.start[:2]), s.minutes))
    return events


def rooms() -> list[ChatRoom]:
    """Pre-created rooms for the 4 hobbies across the 3 proficiency levels."""
    return [
        ChatRoom("guitar-beginner", "Guitar", "Beginner", 128),
        ChatRoom("guitar-intermediate", "Guitar", "Intermediate", 94),
        ChatRoom("guitar-advanced", "Guitar", "Advanced", 41),
        ChatRoom("running-beginner", "Running", "Beginner", 215),
        ChatRoom("running-intermediate", "Running", "Intermediate", 342),
        ChatRoom("running-advanced", "Running", "Advanced", 118),
        ChatRoom("drawing-beginner", "Drawing", "Beginner", 87),
        ChatRoom("drawing-intermediate", "Drawing", "Intermediate", 63),
        ChatRoom("drawing-advanced", "Drawing", "Advanced", 29),
        ChatRoom("chess-beginner", "Chess", "Beginner", 104),
        ChatRoom("chess-intermediate", "Chess", "Intermediate", 156),
        ChatRoom("chess-advanced", "Chess", "Advanced", 52),
    ]


def messages() -> list[ChatMessage]:
    """Default messages for each pre-created room, authored only by members with that hobby."""
    return [
        # Guitar · Beginner (Sasha, Igor, Danylo, Kateryna, Oleh)
        ChatMessage("m1", "guitar-beginner", "Sasha", "SM", "Anyone else stuck on the C to G change? My ring finger lands late every time.", "Mon 18:42"),
        ChatMessage("m2", "guitar-beginner", "Igor", "IV", "Lift all fingers together and aim for the shape, not each string. It clicked for me after a week of one-minute changes.", "Mon 18:55"),
        ChatMessage("m3", "guitar-beginner", ME, "DA", "Same here. Doing 2 minutes on C-G at the start of every session now.", "Mon 19:31", True),
        ChatMessage("m4", "guitar-beginner", "Kateryna", "KZ", "Song 2 finally sounds like the record. Slowing the metronome to 70 was the trick.", "Tue 07:48"),
        ChatMessage("m5", "guitar-beginner", "Sasha", "SM", "Nice. Which song did you pick for the strumming week?", "Tue 08:02"),
        ChatMessage("m6", "guitar-beginner", "Kateryna", "KZ", "Knockin' on Heaven's Door. Four chords, slow, very forgiving.", "Tue 08:10"),
        # Guitar · Intermediate (Marta)
        ChatMessage("m7", "guitar-intermediate", "Marta", "MK", "Barre chords on the 5th fret finally ring clear. Relaxing the thumb behind the neck helped more than squeezing harder.", "Mon 20:15"),
        ChatMessage("m8", "guitar-intermediate", "Marta", "MK", "Working on sixteenth-note funk strumming this week with a metronome at 85 BPM.", "Wed 19:10"),
        # Guitar · Advanced (Lina)
        ChatMessage("m9", "guitar-advanced", "Lina", "LS", "Transcribing a solo by ear in all five CAGED positions today. Slowing the track to 75% keeps the phrasing clean.", "Tue 21:05"),
        ChatMessage("m10", "guitar-advanced", "Lina", "LS", "Anyone experimenting with hybrid picking for wide interval arpeggios?", "Thu 18:40"),
        # Running · Beginner (Iryna)
        ChatMessage("m11", "running-beginner", "Iryna", "IH", "Finished my first 25-minute continuous jog without walking breaks! Keeping the pace conversational made all the difference.", "Tue 07:30"),
        ChatMessage("m12", "running-beginner", "Iryna", "IH", "Remember to do the 5-minute calf and ankle warm-up before heading out.", "Thu 07:45"),
        # Running · Intermediate (Tomas, Iryna)
        ChatMessage("m13", "running-intermediate", "Tomas", "TR", "Long run done: 9.4 km at easy pace. Calves are complaining.", "Sun 10:12"),
        ChatMessage("m14", "running-intermediate", "Iryna", "IH", "Did you stretch after? The mobility routine in my plan helps a lot.", "Sun 10:40"),
        # Running · Advanced (Tomas)
        ChatMessage("m15", "running-advanced", "Tomas", "TR", "Threshold intervals today: 5 x 1 km at 4:05/km with 90s jog recovery. Tough but controlled.", "Wed 18:20"),
        # Drawing · Beginner (Ruta)
        ChatMessage("m16", "drawing-beginner", "Ruta", "RJ", "Two-point perspective boxes are humbling. 20 boxes, maybe 6 look right.", "Sat 16:05"),
        ChatMessage("m17", "drawing-beginner", "Ruta", "RJ", "Drawing from the shoulder instead of the wrist made my straight lines way cleaner today.", "Sun 14:22"),
        # Drawing · Intermediate (Andrii)
        ChatMessage("m18", "drawing-intermediate", "Andrii", "AT", "Practising 2-minute gesture sketches before moving into shading and core shadows.", "Tue 19:50"),
        ChatMessage("m19", "drawing-intermediate", "Andrii", "AT", "Limiting value studies to just three tones really helps group light and shadow.", "Thu 20:15"),
        # Drawing · Advanced (Andrii)
        ChatMessage("m20", "drawing-advanced", "Andrii", "AT", "Working on portrait anatomy and subtle plane changes around the eyes this week.", "Fri 18:30"),
        # Chess · Beginner (Nadia)
        ChatMessage("m21", "chess-beginner", "Nadia", "NB", "Finally remembered to castle before move 8 in all three rapid games today!", "Mon 19:05"),
        ChatMessage("m22", "chess-beginner", "Nadia", "NB", "Doing 10 mate-in-one puzzles every morning with coffee.", "Wed 08:15"),
        # Chess · Intermediate (Petro)
        ChatMessage("m23", "chess-intermediate", "Petro", "PD", "Lost to a fork on move 14 again. Doing knight puzzles all week.", "Wed 21:20"),
        ChatMessage("m24", "chess-intermediate", "Petro", "PD", "Reviewed my endgame rook positions—keeping the rook active behind passed pawns won me two games.", "Fri 20:45"),
        # Chess · Advanced (Petro)
        ChatMessage("m25", "chess-advanced", "Petro", "PD", "Deep-diving into pawn structure imbalances in the Caro-Kann this week.", "Sat 17:10"),
    ]

def demo_account(today: dt.date) -> dict:
    """Saved progress for a "Try the demo" account: a guitar goal in week 3 of 8."""
    demo = plan(today)
    me = profile()
    me.city = "Limassol"
    return {
        "profile": to_json(me), "goal": to_json(demo.goal), "plan_weeks": demo.weeks,
        "milestones": to_json(demo.milestones), "sessions": to_json(demo.sessions),
        "resources": to_json(demo.resources), "practice_days": practice_days(demo.sessions, today),
        "history_days": history_days(demo.goal, today), "earlier_points": EARLIER_POINTS, "goals_completed": 1,
        "habits": dump(habit_events(demo.sessions), []),
    }
