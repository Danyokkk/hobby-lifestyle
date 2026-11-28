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
from project5.agents.calendar import google_link, plan_ics
from project5.agents.streak import calculate_streak
DAILY_PRACTICE_POINTS = 10
from project5.i18n import DAYS_LONG, DAYS_SHORT, MONTHS_SHORT, RU, first_lower, plural, tr
from project5.models import ChatMessage, ChatRoom, Goal, Member, Milestone, Profile, Resource, Session, Plan
POINTS_PER_GOAL = 150  # bonus for finishing every session of a goal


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


def day_label(iso: str, today: dt.date, lang: str = "en") -> str:
    """'Today', 'Tomorrow', or 'Mon 16 Nov' (in the chosen language)."""
    date = dt.date.fromisoformat(iso)
    if date == today:
        return tr("Today", lang)
    if date == today + dt.timedelta(days=1):
        return tr("Tomorrow", lang)
    if date == today - dt.timedelta(days=1):
        return tr("Yesterday", lang)
    return f"{DAYS_SHORT[lang][date.weekday()]} {date.day} {MONTHS_SHORT[lang][date.month - 1]}"


def session_detail(session: Session, lang: str) -> str:
    if not session.template:
        return tr(session.detail, lang)
    milestone = tr(session.milestone, lang)
    return tr(session.template, lang).format(milestone=first_lower(milestone), tempo=session.tempo)


def session_resource(session: Session, lang: str) -> str:
    source, _, title = session.resource.partition(": ")
    return f"{source}: {tr(title, lang)}" if title else session.resource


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
    calendar_url: str


def to_view(session: Session, today: dt.date, lang: str = "en") -> SessionView:
    title = tr(session.title, lang)
    detail = session_detail(session, lang)
    return SessionView(
        id=session.id,
        title=title,
        detail=detail,
        resource=session_resource(session, lang),
        start=session.start,
        end=end_time(session.start, session.minutes),
        minutes=session.minutes,
        day=day_label(session.date, today, lang),
        status=session.status,
        reminder=session.reminder,
        points=session_points(session),
        is_past=session.date < today.isoformat(),
        calendar_url=google_link(title, detail, session.date, session.start, session.minutes),
    )


@dataclasses.dataclass
class MilestoneView:
    week: int
    title: str
    detail: str


@dataclasses.dataclass
class ResourceView:
    kind: str
    source: str
    title: str


class AppState(rx.State):
    # False until load() has filled in the data; pages show skeletons until then.
    ready: bool = False
    today_iso: str = ""

    # Kept in the browser, so the choice survives a reload.
    lang: str = rx.LocalStorage("en", name="hl_lang", sync=True)
    tutorial_seen: str = rx.LocalStorage("", name="hl_tutorial_seen")
    tutorial_step: int = 0
    tutorial_open: bool = False

    profile: Profile = Profile("", "Moderate", 45, [], [])
    goal: Goal = Goal("Guitar", "", "Beginner", "", "")
    plan_weeks: int = 0
    milestones: list[Milestone] = []
    sessions: list[Session] = []
    resources: list[Resource] = []
    practice_days: list[str] = []  # days the 10-minute daily practice was done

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
            return None
        today = dt.date.today()
        plan = seed.plan(today)
        self.today_iso = today.isoformat()
        self.profile = seed.profile()
        self.goal = plan.goal
        self.plan_weeks = plan.weeks
        self.milestones = plan.milestones
        self.sessions = plan.sessions
        self.resources = plan.resources
        self.practice_days = seed.practice_days(plan.sessions, today)
        self.members = seed.members()
        self.rooms = seed.rooms()
        self.messages = seed.messages()
        self.earlier_points = seed.EARLIER_POINTS
        self.goals_completed = 1
        self.ready = True
        if not self.tutorial_seen:
            self.tutorial_open = True
        return None

    # ---------- language ----------

    def _t(self, text: str) -> str:
        return tr(text, self.lang)

    @rx.var
    def texts(self) -> dict[str, str]:
        """Every screen text in the current language, keyed by its English text."""
        if self.lang == "ru":
            return dict(RU)
        return {key: key for key in RU}

    @rx.event
    def set_lang(self, lang: str | list[str]):
        self.lang = lang if isinstance(lang, str) else lang[0]

    # ---------- tutorial ----------

    @rx.event
    def open_tutorial(self):
        self.tutorial_step = 0
        self.tutorial_open = True

    @rx.event
    def tutorial_next(self):
        if self.tutorial_step < 3:
            self.tutorial_step += 1
            return
        self.close_tutorial()

    @rx.event
    def tutorial_back(self):
        self.tutorial_step = max(0, self.tutorial_step - 1)

    @rx.event
    def close_tutorial(self):
        self.tutorial_open = False
        self.tutorial_seen = "1"

    # ---------- derived numbers ----------

    def _active_days(self) -> set[str]:
        days = {s.date for s in self.sessions if s.status == "done"}
        return days | set(self.practice_days)
    @rx.var

    def practice_minutes(self) -> int:
        return self.profile.session_minutes

    @rx.var
    def points(self) -> int:
        """Calculates total points earned from completed sessions and daily practice."""
        done_points = sum(
            (10 + s.minutes // 5) for s in self.sessions if s.status == "done"
        )
        DAILY_PRACTICE_POINTS = 10
        return self.earlier_points + done_points + (DAILY_PRACTICE_POINTS * len(self.practice_days))

    @rx.var
    def streak(self) -> int:
        """Computes active streak dynamically using the new streak agent."""
        plan = Plan(
            goal=self.goal,
            weeks=self.plan_weeks,
            milestones=self.milestones,
            sessions=self.sessions,
            resources=self.resources,
        )
        return calculate_streak(plan, self.today_iso)



    @rx.var
    def today_done(self) -> bool:
        return self.today_iso in self._active_days()

    @rx.var
    def streak_label(self) -> str:
        n = self.streak
        return plural(n, self.lang, ("day", "days"), ("день", "дня", "дней"))

    @rx.var
    def practice_done_today(self) -> bool:
        return self.today_iso in self.practice_days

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
    def goal_target(self) -> str:
        return self._t(self.goal.target)

    @rx.var
    def goal_hobby(self) -> str:
        return self._t(self.goal.hobby)

    @rx.var
    def goal_level(self) -> str:
        return self._t(self.goal.level)

    @rx.var
    def current_milestone(self) -> str:
        for milestone in self.milestones:
            if milestone.week == self.current_week:
                return self._t(milestone.title)
        return ""

    @rx.var
    def milestone_views(self) -> list[MilestoneView]:
        return [MilestoneView(m.week, self._t(m.title), self._t(m.detail)) for m in self.milestones]

    @rx.var
    def resource_views(self) -> list[ResourceView]:
        return [ResourceView(self._t(r.kind), r.source, self._t(r.title)) for r in self.resources]

    @rx.var
    def deadline_label(self) -> str:
        if not self.goal.deadline:
            return ""
        return day_label(self.goal.deadline, parse_day(self.today_iso), self.lang)

    @rx.var
    def today_label(self) -> str:
        today = parse_day(self.today_iso)
        return f"{DAYS_LONG[self.lang][today.weekday()]}, {today.day} {MONTHS_SHORT[self.lang][today.month - 1]}"

    @rx.var
    def today_sessions(self) -> list[SessionView]:
        found = [s for s in self.sessions if s.date == self.today_iso]
        today = parse_day(self.today_iso)
        return [to_view(s, today, self.lang) for s in sorted(found, key=lambda s: s.start)]

    @rx.var
    def next_session(self) -> list[SessionView]:
        """The next planned session after today (a list so the UI can use foreach)."""
        later = [s for s in self.sessions if s.date > self.today_iso and s.status == "planned"]
        if not later:
            return []
        first = min(later, key=lambda s: (s.date, s.start))
        return [to_view(first, parse_day(self.today_iso), self.lang)]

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

    def complete(self, session_id: str) -> str:
        """Mark a session done and return the message to show (used by the assistant too)."""
        session = self._find(session_id)
        if session is None:
            return self._t("That session no longer exists.")
        streak_before = self.streak
        session.status = "done"
        session.reminder = False
        # Goal reached: every session that was not skipped is done.
        if all(s.status in ("done", "skipped") for s in self.sessions):
            self.goals_completed += 1
            self.earlier_points += POINTS_PER_GOAL
            return self._t("Goal reached: {goal}. +{points} points.").format(
                goal=self._t(self.goal.target), points=POINTS_PER_GOAL)
        if self.streak > streak_before:
            return self._t("+{points} points. Streak: {days} {label}.").format(
                points=session_points(session), days=self.streak, label=self.streak_label)
        return self._t("+{points} points. {title} done.").format(
            points=session_points(session), title=self._t(session.title))

    @rx.event
    def toggle_done(self, session_id: str):
        session = self._find(session_id)
        if session is None:
            return rx.toast.error(self._t("That session no longer exists."))
        if session.status == "done":
            session.status = "planned"
            return None
        return rx.toast.success(self.complete(session_id))

    @rx.event
    def toggle_practice(self):
        """The 10-minute daily practice: keeps the streak on days without a session."""
        if self.today_iso in self.practice_days:
            self.practice_days = [d for d in self.practice_days if d != self.today_iso]
            return None
        self.practice_days = [*self.practice_days, self.today_iso]
        return rx.toast.success(self._t("+{points} points. Streak: {days} {label}.").format(
            points=DAILY_PRACTICE_POINTS, days=self.streak, label=self.streak_label))

    @rx.var
    def practice_minutes(self) -> int:
        return self.profile.session_minutes

    def skip(self, session_id: str) -> str:
        session = self._find(session_id)
        if session is None:
            return self._t("That session no longer exists.")
        session.status = "skipped"
        session.reminder = False
        return self._t("Skipped {title}.").format(title=self._t(session.title))

    @rx.event
    def skip_session(self, session_id: str):
        return rx.toast(self.skip(session_id))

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
        return rx.toast.success(self._t("{plan} is now your plan.").format(plan=self._t(name)))

    # ---------- Google Calendar ----------

    @rx.event
    def export_calendar(self):
        """Download every upcoming planned session as an .ics file for Google Calendar."""
        today = parse_day(self.today_iso)
        events = []
        for s in self.sessions:
            if s.status != "planned" or s.date < self.today_iso:
                continue
            view = to_view(s, today, self.lang)
            events.append({
                "id": s.id, "title": view.title, "details": f"{view.detail}\n{view.resource}",
                "date": s.date, "start": s.start, "minutes": s.minutes, "reminder": s.reminder,
            })
        if not events:
            return rx.toast(self._t("No upcoming sessions to export."))
        ics = plan_ics(events, f"Hobby Lifestyle: {self._t(self.goal.target)}")
        return [
            rx.download(data=ics, filename="hobby-lifestyle-plan.ics"),
            rx.toast.success(self._t("Plan saved. In Google Calendar: Settings, Import, choose the file.")),
        ]
