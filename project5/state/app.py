"""AppState: the one place that owns the user's data.

Feature states (Today, Plan, Community, ...) inherit from AppState, so they
can read and change this data directly. Shared backend memory lets multiple
browser tabs log into different profiles and chat with each other.
"""

from __future__ import annotations

import copy
import dataclasses
import datetime as dt

import reflex as rx

from project5 import seed
from project5.agents import make_plan
from project5.agents.calendar import google_link, plan_ics
from project5.agents.planner import monday_of
from project5.agents.streak import DAILY_PRACTICE_MINUTES, DAILY_PRACTICE_POINTS, daily_streak
from project5.i18n import DAYS_LONG, DAYS_SHORT, MONTHS_SHORT, RU, first_lower, plural, tr
from project5.models import ChatMessage, ChatRoom, Goal, Member, Milestone, Profile, Resource, Session

POINTS_PER_GOAL = 150  # bonus for finishing every session of a goal

DEFAULT_HOBBY_TARGETS = {
    "Guitar": "Play 5 songs on guitar",
    "Running": "Run 10 km under 50 minutes",
    "Drawing": "Draw 20 perspective sketches",
    "Chess": "Reach 1400 rapid rating",
}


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


@dataclasses.dataclass
class ProfileOptionView:
    """Pre-formatted row for the profile switcher modal."""

    id: str
    name: str
    initials: str
    detail: str
    points: int
    is_current: bool


# ---------- Shared In-Memory Store Across Tabs ----------

@dataclasses.dataclass
class _UserAccount:
    id: str
    profile: Profile
    goal: Goal
    plan_weeks: int
    milestones: list[Milestone]
    sessions: list[Session]
    resources: list[Resource]
    practice_days: list[str]
    earlier_points: int = 0
    goals_completed: int = 1
    subscription: str = "Basic"
    requested: list[str] = dataclasses.field(default_factory=list)


_STORE_READY: bool = False
_ACCOUNTS: dict[str, _UserAccount] = {}
_MEMBERS: dict[str, Member] = {}
_ROOMS: list[ChatRoom] = []
_MESSAGES: list[ChatMessage] = []


def _sync_member(acc: _UserAccount, today: dt.date):
    done_pts = sum(session_points(s) for s in acc.sessions if s.status == "done")
    pts = acc.earlier_points + done_pts + DAILY_PRACTICE_POINTS * len(acc.practice_days)
    active = {s.date for s in acc.sessions if s.status == "done"} | set(acc.practice_days)
    st = daily_streak(active, today)
    _MEMBERS[acc.id] = Member(
        id=acc.id,
        name=acc.profile.name,
        initials=(acc.profile.name[:2] or "ME").upper(),
        hobby=acc.goal.hobby,
        level=acc.goal.level,
        points=pts,
        streak=st,
        city=getattr(acc.profile, "city", "Kyiv") or "Kyiv",
        show_on_leaderboard=acc.profile.show_on_leaderboard,
    )


def _make_preset_account(
    uid: str,
    name: str,
    city: str,
    hobby: str,
    target: str,
    level: str,
    target_pts: int,
    today: dt.date,
    show_on_leaderboard: bool = True,
) -> _UserAccount:
    prof = Profile(
        name=name,
        fitness="Moderate",
        session_minutes=45,
        skills=["Fundamentals"],
        free_slots=copy.deepcopy(seed.profile().free_slots),
        show_on_leaderboard=show_on_leaderboard,
        city=city,
    )
    start = monday_of(today) - dt.timedelta(weeks=2)
    g = Goal(
        hobby=hobby,
        target=target,
        level=level,
        start_date=start.isoformat(),
        deadline=(start + dt.timedelta(weeks=8, days=-1)).isoformat(),
    )
    res = make_plan(prof, g, seed.members(), today)
    assert res.plan is not None, res.error
    for n, s in enumerate([s for s in res.plan.sessions if s.date < today.isoformat()]):
        s.status = "skipped" if n in (2, 7) else "done"
        s.reminder = False
    p_days = seed.practice_days(res.plan.sessions, today)
    earned = sum(session_points(s) for s in res.plan.sessions if s.status == "done") + DAILY_PRACTICE_POINTS * len(p_days)
    return _UserAccount(
        id=uid,
        profile=prof,
        goal=g,
        plan_weeks=res.plan.weeks,
        milestones=res.plan.milestones,
        sessions=res.plan.sessions,
        resources=res.plan.resources,
        practice_days=p_days,
        earlier_points=max(0, target_pts - earned),
        goals_completed=1,
    )


def _ensure_store(today: dt.date):
    global _STORE_READY, _ROOMS, _MESSAGES
    if _STORE_READY:
        return

    # 1. Default user: Danylo (u0)
    d_plan = seed.plan(today)
    d_prof = seed.profile()
    d_prof.city = "Limassol"
    d_acc = _UserAccount(
        id="u0",
        profile=d_prof,
        goal=d_plan.goal,
        plan_weeks=d_plan.weeks,
        milestones=d_plan.milestones,
        sessions=d_plan.sessions,
        resources=d_plan.resources,
        practice_days=seed.practice_days(d_plan.sessions, today),
        earlier_points=seed.EARLIER_POINTS,
        goals_completed=1,
    )
    _ACCOUNTS["u0"] = d_acc
    _sync_member(d_acc, today)

    # 2. Build accounts directly from seed.members()
    for m in seed.members():
        _MEMBERS[m.id] = copy.deepcopy(m)
        acc = _make_preset_account(
            uid=m.id,
            name=m.name,
            city=m.city,
            hobby=m.hobby,
            target=DEFAULT_HOBBY_TARGETS.get(m.hobby, "Play 5 songs on guitar"),
            level=m.level,
            target_pts=m.points,
            today=today,
            show_on_leaderboard=m.show_on_leaderboard,
        )
        _ACCOUNTS[m.id] = acc
        _MEMBERS[m.id] = copy.deepcopy(m)

    _ROOMS = copy.deepcopy(seed.rooms())
    name_to_id = {m.name: m.id for m in _MEMBERS.values()}
    _MESSAGES = [
        dataclasses.replace(msg, author_id=name_to_id.get(msg.author, ""))
        for msg in seed.messages()
    ]
    _STORE_READY = True


class AppState(rx.State):
    # False until load() has filled in the data; pages show skeletons until then.
    ready: bool = False
    today_iso: str = ""

    # Per-tab logged-in user ID (defaults to Danylo "u0").
    user_id: str = "u0"
    switcher_open: bool = False
    new_profile_name: str = ""
    new_profile_city: str = "Kyiv"
    new_profile_hobby: str = "Guitar"
    new_profile_level: str = "Beginner"
    new_profile_error: str = ""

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

    # ---------- internal store sync ----------

    def _refresh_shared(self, today: dt.date | None = None):
        today = today or parse_day(self.today_iso)
        _ensure_store(today)
        self.members = [copy.deepcopy(m) for uid, m in _MEMBERS.items() if uid != self.user_id]
        # A room for a specific hobby is ONLY visible to hobbyists with that hobby selected
        self.rooms = [copy.deepcopy(r) for r in _ROOMS if r.hobby == self.goal.hobby]
        self.messages = copy.deepcopy(_MESSAGES)

    def _load_user(self, uid: str, today: dt.date):
        _ensure_store(today)
        if uid not in _ACCOUNTS:
            uid = "u0"
        acc = _ACCOUNTS[uid]
        self.user_id = acc.id
        self.profile = copy.deepcopy(acc.profile)
        self.goal = copy.deepcopy(acc.goal)
        self.plan_weeks = acc.plan_weeks
        self.milestones = copy.deepcopy(acc.milestones)
        self.sessions = copy.deepcopy(acc.sessions)
        self.resources = copy.deepcopy(acc.resources)
        self.practice_days = list(acc.practice_days)
        self.earlier_points = acc.earlier_points
        self.goals_completed = acc.goals_completed
        self.subscription = acc.subscription
        self._refresh_shared(today)

    def _persist_account(self):
        if not self.ready:
            return
        today = parse_day(self.today_iso)
        _ensure_store(today)
        prev = _ACCOUNTS.get(self.user_id)
        req = list(prev.requested) if prev else []
        acc = _UserAccount(
            id=self.user_id,
            profile=copy.deepcopy(self.profile),
            goal=copy.deepcopy(self.goal),
            plan_weeks=self.plan_weeks,
            milestones=copy.deepcopy(self.milestones),
            sessions=copy.deepcopy(self.sessions),
            resources=copy.deepcopy(self.resources),
            practice_days=list(self.practice_days),
            earlier_points=self.earlier_points,
            goals_completed=self.goals_completed,
            subscription=self.subscription,
            requested=req,
        )
        _ACCOUNTS[self.user_id] = acc
        _sync_member(acc, today)
        self._refresh_shared(today)

    # ---------- loading ----------

    @rx.event
    def load(self):
        """Fill in the starting data once per visitor, and refresh shared messages on page navigation."""
        today = dt.date.today()
        self.today_iso = today.isoformat()
        if not self.ready:
            self._load_user(self.user_id or "u0", today)
            self.ready = True
            if not self.tutorial_seen:
                self.tutorial_open = True
            return None
        self._refresh_shared(today)
        return None

    # ---------- multi-profile login / switcher ----------

    @rx.var
    def login_profile_views(self) -> list[ProfileOptionView]:
        today = parse_day(self.today_iso)
        _ensure_store(today)
        out: list[ProfileOptionView] = []
        for uid in _ACCOUNTS:
            m = _MEMBERS.get(uid)
            if m is None:
                continue
            detail = f"{self._t(m.hobby)} · {self._t(m.level)} · {m.city}"
            out.append(
                ProfileOptionView(
                    id=m.id,
                    name=m.name,
                    initials=m.initials,
                    detail=detail,
                    points=m.points,
                    is_current=(m.id == self.user_id),
                )
            )
        return out

    @rx.event
    def open_switcher(self):
        self._refresh_shared()
        self.new_profile_error = ""
        self.switcher_open = True

    @rx.event
    def close_switcher(self):
        self.switcher_open = False
        self.new_profile_error = ""

    @rx.event
    def set_new_profile_name(self, value: str):
        self.new_profile_name = value
        self.new_profile_error = ""

    @rx.event
    def set_new_profile_city(self, value: str):
        self.new_profile_city = value

    @rx.event
    def set_new_profile_hobby(self, value: str | list[str]):
        self.new_profile_hobby = value if isinstance(value, str) else value[0]

    @rx.event
    def set_new_profile_level(self, value: str | list[str]):
        self.new_profile_level = value if isinstance(value, str) else value[0]

    @rx.event
    def switch_profile(self, target_user_id: str):
        today = parse_day(self.today_iso)
        self._persist_account()
        self._load_user(target_user_id, today)
        self.switcher_open = False
        return rx.toast.success(f"Logged in as {self.profile.name}.")

    @rx.event
    def create_and_login_profile(self, form_data: dict | None = None):
        name = self.new_profile_name.strip()
        if not name:
            self.new_profile_error = "Enter a name for the profile."
            return None
        if len(name) > 28:
            self.new_profile_error = "Keep the name under 28 characters."
            return None
        today = parse_day(self.today_iso)
        self._persist_account()
        uid = f"u{len(_MEMBERS) + 1}"
        acc = _make_preset_account(
            uid=uid,
            name=name,
            city=self.new_profile_city.strip() or "Kyiv",
            hobby=self.new_profile_hobby,
            target=DEFAULT_HOBBY_TARGETS.get(self.new_profile_hobby, "Play 5 songs on guitar"),
            level=self.new_profile_level,
            target_pts=0,
            today=today,
        )
        acc.practice_days = []
        acc.earlier_points = 0
        acc.goals_completed = 0
        _ACCOUNTS[uid] = acc
        _sync_member(acc, today)
        self.new_profile_name = ""
        self.new_profile_error = ""
        self._load_user(uid, today)
        self.switcher_open = False
        return rx.toast.success(f"Created and logged in as {self.profile.name}.")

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
    def points(self) -> int:
        done = sum(session_points(s) for s in self.sessions if s.status == "done")
        return self.earlier_points + done + DAILY_PRACTICE_POINTS * len(self.practice_days)

    @rx.var
    def streak(self) -> int:
        """Days in a row with at least one thing done (see agents/streak.py)."""
        return daily_streak(self._active_days(), parse_day(self.today_iso))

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
            self._persist_account()
            return self._t("Goal reached: {goal}. +{points} points.").format(
                goal=self._t(self.goal.target), points=POINTS_PER_GOAL)
        self._persist_account()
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
            self._persist_account()
            return None
        return rx.toast.success(self.complete(session_id))

    @rx.event
    def toggle_practice(self):
        """The 10-minute daily practice: keeps the streak on days without a session."""
        if self.today_iso in self.practice_days:
            self.practice_days = [d for d in self.practice_days if d != self.today_iso]
            self._persist_account()
            return None
        self.practice_days = [*self.practice_days, self.today_iso]
        self._persist_account()
        return rx.toast.success(self._t("+{points} points. Streak: {days} {label}.").format(
            points=DAILY_PRACTICE_POINTS, days=self.streak, label=self.streak_label))

    @rx.var
    def practice_minutes(self) -> int:
        return DAILY_PRACTICE_MINUTES

    def skip(self, session_id: str) -> str:
        session = self._find(session_id)
        if session is None:
            return self._t("That session no longer exists.")
        session.status = "skipped"
        session.reminder = False
        self._persist_account()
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
            self._persist_account()

    def move_session(self, session_id: str, date: str, start: str, minutes: int):
        session = self._find(session_id)
        if session is None:
            return
        session.date = date
        session.start = start
        session.minutes = minutes
        session.status = "planned"
        self.sessions = sorted(self.sessions, key=lambda s: (s.date, s.start))
        self._persist_account()

    @rx.event
    def set_reminder(self, session_id: str, enabled: bool):
        session = self._find(session_id)
        if session is not None:
            session.reminder = enabled
            self._persist_account()

    @rx.event
    def choose_subscription(self, name: str):
        self.subscription = name
        self._persist_account()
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