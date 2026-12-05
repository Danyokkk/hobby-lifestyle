"""Data model for Hobby Lifestyle.

Every piece of data the app keeps is one of these small dataclasses. They are
plain Python (no database, no Reflex imports) so the plan generator and the
tests can use them without starting the web app. Reflex knows how to send
dataclasses to the browser, so the same objects also live in the UI state.
"""

from __future__ import annotations

import dataclasses

# Fixed vocabularies. Using tuples keeps the order stable for dropdowns.
DAYS: tuple[str, ...] = ("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")
LEVELS: tuple[str, ...] = ("Beginner", "Intermediate", "Advanced")
FITNESS_LEVELS: tuple[str, ...] = ("Light", "Moderate", "Active")
HOBBIES: tuple[str, ...] = ("Guitar", "Running", "Drawing", "Chess")
SESSION_LENGTHS: tuple[int, ...] = (20, 30, 45, 60)
AVATAR_COLORS: tuple[str, ...] = ("ember", "ocean", "forest", "grape", "rose", "sand")
HOBBY_NAME_MAX = 32


def clean_hobby(text: str) -> str:
    """A hobby as the app stores it: one of HOBBIES, or the person's own name for it.

    Spaces are tidied and the first letter is made upper case, so "pottery" and "Pottery " are the same
    hobby (and match each other in Connect). A name that is one of ours in other case becomes ours.
    Returns "" when the text cannot be a hobby name: empty, too long, or no letters at all."""
    name = " ".join(str(text or "").split())
    if not name or len(name) > HOBBY_NAME_MAX or not any(ch.isalpha() for ch in name):
        return ""
    if any(not (ch.isalnum() or ch in " -'&.+/") for ch in name):
        return ""
    for known in HOBBIES:
        if name.casefold() == known.casefold():
            return known
    return name[0].upper() + name[1:]


@dataclasses.dataclass
class FreeSlot:
    """One window in the weekly timetable when the user can practise."""

    id: str
    day: str  # one of DAYS
    start: str  # "HH:MM", 24-hour clock
    end: str  # "HH:MM", later than start


@dataclasses.dataclass
class Profile:
    """What the user told us about themselves during onboarding."""

    name: str
    fitness: str  # one of FITNESS_LEVELS
    session_minutes: int  # preferred session length
    skills: list[str]  # things they already know, e.g. "Open chords"
    free_slots: list[FreeSlot]
    show_on_leaderboard: bool = True  # also: suggested to others in Connect
    city: str = ""  # typed by the user; nothing is preset
    hobbies: list[str] = dataclasses.field(default_factory=list)  # other hobbies they are into (Connect matches)
    avatar_url: str = ""  # the Google profile photo, if they signed in with Google
    avatar_color: str = ""  # one of AVATAR_COLORS, for the initials avatar
    share_calendar: bool = True  # friends see their practice times (titles and times, never details)
    setup_done: bool = False  # finished the setup steps once ("Run setup" glows until then)


@dataclasses.dataclass
class Goal:
    """A measurable hobby target with a deadline."""

    hobby: str  # one of HOBBIES, or the person's own (see clean_hobby)
    target: str  # "Play 5 songs on guitar"
    level: str  # one of LEVELS, the level the user starts from
    start_date: str  # ISO date, always a Monday
    deadline: str  # ISO date


@dataclasses.dataclass
class Resource:
    """A guide, video or drill the Researcher picked for the goal."""

    title: str
    kind: str  # "Video", "Article", "Drill", "Book", "App"
    source: str  # where it comes from, e.g. "JustinGuitar"
    url: str = ""  # a checked https link (web research), or "" for the built-in list
    note: str = ""  # one line on why it helps


@dataclasses.dataclass
class Milestone:
    """What one week of the plan is aiming for."""

    week: int  # 1-based
    title: str
    detail: str


@dataclasses.dataclass
class Session:
    """One practice session placed into a free slot."""

    id: str
    week: int
    date: str  # ISO date
    start: str  # "HH:MM"
    minutes: int
    title: str
    detail: str
    resource: str
    status: str = "planned"  # "planned" | "done" | "skipped"
    reminder: bool = True
    # The untranslated pieces of `detail`, so it can be shown in any language:
    # detail == template.format(milestone=milestone.lower(), tempo=tempo).
    template: str = ""
    milestone: str = ""
    tempo: int = 0


@dataclasses.dataclass
class Plan:
    """The generated training plan: weekly milestones plus sessions."""

    goal: Goal
    weeks: int
    milestones: list[Milestone]
    sessions: list[Session]
    resources: list[Resource]


@dataclasses.dataclass
class AgentStep:
    """One line of the trace shown while the helpers build a plan."""

    role: str  # "Researcher" | "Planner" | "Checker" | "Connector"
    summary: str
    ok: bool = True  # False for "found problems" or "fell back", shown with a warning icon


@dataclasses.dataclass
class PlanResult:
    """What make_plan returns: either a plan or a readable error."""

    ok: bool
    plan: Plan | None
    steps: list[AgentStep]
    error: str = ""
    # How the plan was made: "ai" (model + checks) or "rules" (built-in planner).
    engine: str = "rules"
    rounds: int = 0  # model drafts sent
    seconds: float = 0.0
    tokens_in: int = 0
    tokens_out: int = 0
    cost: float = 0.0  # dollars, from PRICE_IN / PRICE_OUT


@dataclasses.dataclass
class Member:
    """Another person on the leaderboard or in Connect. Only public fields
    live here: never their timetable or plan."""

    id: str
    name: str
    initials: str
    hobby: str
    level: str
    points: int
    streak: int
    city: str
    show_on_leaderboard: bool = True
    hobbies: list[str] = dataclasses.field(default_factory=list)
    avatar: str = ""  # photo address, or ""
    color: str = ""  # initials avatar colour
