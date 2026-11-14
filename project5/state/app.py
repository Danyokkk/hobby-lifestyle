"""AppState: the one place that owns the user's data.

Feature states (Today, Plan, Community, ...) inherit from AppState, so they
can read and change this data directly. Everything here is per browser tab:
each visitor gets their own copy, nobody sees anyone else's plan.
"""

from __future__ import annotations

import dataclasses
import datetime as dt

import reflex as rx

from project5 import seed
from project5.models import (
    DAYS,
    ChatMessage,
    ChatRoom,
    Goal,
    Member,
    Milestone,
    Profile,
    Resource,
    Session,
)

POINTS_PER_GOAL = 150  # bonus for finishing every session of a goal
MONTHS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def session_points(session: Session) -> int:
    """10 points for showing up, plus 1 for every 5 minutes practised."""
    return 10 + session.minutes // 5


def end_time(start: str, minutes: int) -> str:
    hours, mins = map(int, start.split(":"))
    total = hours * 60 + mins + minutes
    return f"{total // 60 % 24:02d}:{total % 60:02d}"


def parse_day(iso: str) -> dt.date:
    """ISO text -> date; falls back to the real today before load() ran."""
    return dt.date.fromisoformat(iso) if iso else dt.date.today()


def day_label(iso: str, today: dt.date) -> str:
    """'Today', 'Tomorrow', or 'Mon 16 Nov'."""
    date = dt.date.fromisoformat(iso)
    if date == today:
        return "Today"
    if date == today + dt.timedelta(days=1):
        return "Tomorrow"
    if date == today - dt.timedelta(days=1):
        return "Yesterday"
    return f"{DAYS[date.weekday()]} {date.day} {MONTHS[date.month - 1]}"


@dataclasses.dataclass
class SessionView:
    """A session with every label pre-formatted for the screen."""

    id: str
    title: str
    detail: str
    resource: str
    start: str
    end: str
    minutes: int
    day: str
    status: str
    reminder: bool
    points: int
    is_past: bool


def to_view(session: Session, today: dt.date) -> SessionView:
    return SessionView(
        id=session.id,
        title=session.title,
        detail=session.detail,
        resource=session.resource,
        start=session.start,
        end=end_time(session.start, session.minutes),
        minutes=session.minutes,
        day=day_label(session.date, today),
        status=session.status,
        reminder=session.reminder,
        points=session_points(session),
        is_past=session.date < today.isoformat(),
    )


class AppState(rx.State):
    # False until load() has filled in the data; pages show skeletons until then.
    ready: bool = False
    today_iso: str = ""

    profile: Profile = Profile("", "Moderate", 45, [], [])
    goal: Goal = Goal("Guitar", "", "Beginner", "", "")
    plan_weeks: int = 0
    milestones: list[Milestone] = []
    sessions: list[Session] = []
    resources: list[Resource] = []

    members: list[Member] = []
    rooms: list[ChatRoom] = []
    messages: list[ChatMessage] = []

    earlier_points: int = 0
    goals_completed: int = 0
    subscription: str = "Basic"

    # ---------- loading ----------

    @rx.event
    def load(self):
        """Fill in the starting data once per visitor (runs on every page load)."""
        if self.ready:
            return
        today = dt.date.today()
        plan = seed.plan(today)
        self.today_iso = today.isoformat()
        self.profile = seed.profile()
        self.goal = plan.goal
        self.plan_weeks = plan.weeks
        self.milestones = plan.milestones
        self.sessions = plan.sessions
        self.resources = plan.resources
        self.members = seed.members()
        self.rooms = seed.rooms()
        self.messages = seed.messages()
        self.earlier_points = seed.EARLIER_POINTS
        self.goals_completed = 1
        self.ready = True

    # ---------- derived numbers ----------

    @rx.var
    def points(self) -> int:
        done = sum(session_points(s) for s in self.sessions if s.status == "done")
        return self.earlier_points + done

    @rx.var
    def streak(self) -> int:
        """Completed sessions in a row, counting back from the latest past one.
        Days without a planned session do not break it; a skip does."""
        count = 0
        past = sorted(
            (s for s in self.sessions if s.date <= self.today_iso and s.status != "planned"),
            key=lambda s: (s.date, s.start),
            reverse=True,
        )
        for session in past:
            if session.status != "done":
                break
            count += 1
        return count

    @rx.var
    def current_week(self) -> int:
        if not self.goal.start_date:
            return 1
        start = dt.date.fromisoformat(self.goal.start_date)
        week = (parse_day(self.today_iso) - start).days // 7 + 1
        return max(1, min(self.plan_weeks or 1, week))

    @rx.var
    def goal_progress(self) -> int:
        """Share of the plan's sessions completed, in percent."""
        if not self.sessions:
            return 0
        done = sum(1 for s in self.sessions if s.status == "done")
        return round(done * 100 / len(self.sessions))

    @rx.var
    def sessions_done_total(self) -> int:
        return sum(1 for s in self.sessions if s.status == "done")

    @rx.var
    def week_done(self) -> int:
        week = self.current_week
        return sum(1 for s in self.sessions if s.week == week and s.status == "done")

    @rx.var
    def week_total(self) -> int:
        week = self.current_week
        return sum(1 for s in self.sessions if s.week == week)

    @rx.var
    def current_milestone(self) -> str:
        for milestone in self.milestones:
            if milestone.week == self.current_week:
                return milestone.title
        return ""

    @rx.var
    def deadline_label(self) -> str:
        if not self.goal.deadline:
            return ""
        return day_label(self.goal.deadline, parse_day(self.today_iso))

    @rx.var
    def today_label(self) -> str:
        today = parse_day(self.today_iso)
        names = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
        return f"{names[today.weekday()]}, {today.day} {MONTHS[today.month - 1]}"

    @rx.var
    def today_sessions(self) -> list[SessionView]:
        found = [s for s in self.sessions if s.date == self.today_iso]
        return [to_view(s, parse_day(self.today_iso)) for s in sorted(found, key=lambda s: s.start)]

    @rx.var
    def next_session(self) -> list[SessionView]:
        """The next planned session after today (a list so the UI can use foreach)."""
        later = [s for s in self.sessions if s.date > self.today_iso and s.status == "planned"]
        if not later:
            return []
        first = min(later, key=lambda s: (s.date, s.start))
        return [to_view(first, parse_day(self.today_iso))]

    @rx.var
    def my_rank(self) -> int:
        """Your place among people with the same hobby and level (0 = hidden)."""
        if not self.profile.show_on_leaderboard:
            return 0
        others = [
            m.points
            for m in self.members
            if m.hobby == self.goal.hobby and m.level == self.goal.level and m.show_on_leaderboard
        ]
        return 1 + sum(1 for p in others if p > self.points)

    @rx.var
    def initials(self) -> str:
        return (self.profile.name[:2] or "Me").upper()

    # ---------- changing sessions ----------

    def _find(self, session_id: str) -> Session | None:
        for session in self.sessions:
            if session.id == session_id:
                return session
        return None

    @rx.event
    def toggle_done(self, session_id: str):
        session = self._find(session_id)
        if session is None:
            return rx.toast.error("That session no longer exists.")
        if session.status == "done":
            session.status = "planned"
            return None
        session.status = "done"
        session.reminder = False
        # Goal reached: every session that was not skipped is done.
        if all(s.status in ("done", "skipped") for s in self.sessions):
            self.goals_completed += 1
            self.earlier_points += POINTS_PER_GOAL
            return rx.toast.success(f"Goal reached: {self.goal.target}. +{POINTS_PER_GOAL} points.")
        return rx.toast.success(f"+{session_points(session)} points. {session.title} done.")

    @rx.event
    def skip_session(self, session_id: str):
        session = self._find(session_id)
        if session is None:
            return None
        session.status = "skipped"
        session.reminder = False
        return rx.toast(f"Skipped {session.title}.")

    @rx.event
    def restore_session(self, session_id: str):
        session = self._find(session_id)
        if session is not None:
            session.status = "planned"
            session.reminder = True

    def move_session(self, session_id: str, date: str, start: str, minutes: int):
        session = self._find(session_id)
        if session is None:
            return
        session.date = date
        session.start = start
        session.minutes = minutes
        session.status = "planned"
        self.sessions = sorted(self.sessions, key=lambda s: (s.date, s.start))

    @rx.event
    def set_reminder(self, session_id: str, enabled: bool):
        session = self._find(session_id)
        if session is not None:
            session.reminder = enabled

    @rx.event
    def choose_subscription(self, name: str):
        self.subscription = name
        return rx.toast.success(f"{name} is now your plan.")
