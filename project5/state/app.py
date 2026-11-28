"""AppState: the one place that owns the user's data.

Feature states (Today, Plan, Community, ...) inherit from AppState, so they
can read and change this data directly. Each browser is signed into one
account (a session cookie checked on the server); every change is saved to
the database right away (project5/store.py), so progress survives restarts
and follows the user to other devices. Only the language and the quick-tour
flag stay in the browser.
"""

from __future__ import annotations

import copy
import dataclasses
import datetime as dt
import logging
import os
import secrets

import reflex as rx

from project5 import rules as scoring
from project5 import seed, store
from project5.agents import habits, health, streak
from project5.agents.adjust import fit_around_busy
from project5.agents.calendar import (
    fetch_busy,
    google_link,
    looks_like_ical_url,
    plan_ics,
    remove_feed,
    subscribe_links,
    write_feed,
)
from project5.agents.planner import to_minutes
from project5.i18n import DAYS_LONG, DAYS_SHORT, MONTHS_LONG, MONTHS_SHORT, RU, first_lower, plural, tr
from project5.models import DAYS, ChatMessage, ChatRoom, Goal, Member, Milestone, Profile, Resource, Session
from project5.rules import Rules

log = logging.getLogger(__name__)

CALENDAR_SYNC_MINUTES = 15  # read the user's own calendar again after this long

DEFAULT_HOBBY_TARGETS = {
    "Guitar": "Play 5 songs on guitar",
    "Running": "Run 10 km under 50 minutes",
    "Drawing": "Draw 20 perspective sketches",
    "Chess": "Reach 1400 rapid rating",
}


def session_points(session: Session, rules: Rules | None = None) -> int:
    """The admin's base points for showing up, plus 1 for every N minutes."""
    return scoring.session_points(session.minutes, rules or Rules())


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
    calendar_url: str


def to_view(session: Session, today: dt.date, lang: str = "en", rules: Rules | None = None) -> SessionView:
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
        points=session_points(session, rules),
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
    url: str = ""
    note: str = ""


@dataclasses.dataclass
class HealthView:
    """One problem the plan health check found, ready to show."""

    kind: str
    severity: str  # "high" | "medium" | "low"
    text: str
    fix: str


@dataclasses.dataclass
class DayCell:
    """One day in the streak week row or the streak calendar."""

    iso: str  # "" for the empty cells before the 1st of a month
    label: str  # "Mo" in the week row, "21" in the month
    status: str  # done | frozen | missed | pending | future | none
    is_today: bool
    band: str = ""  # where the cell sits in a run of streak days: "start", "end", "solo", "mid" or ""


@dataclasses.dataclass
class Coach:
    """The assistant's note on Today: one short, personal line."""

    icon: str
    title: str
    text: str
    tone: str  # "risk" | "good" | "info"


# Pages a new account can open before it has a plan.
SETUP_ROUTES = ("/onboarding", "/goal", "/profile", "/plans", "/admin")
# Cookies over https only, when the app runs at an https address.
SECURE_COOKIE = os.getenv("PUBLIC_URL", "").strip().startswith("https://")


def board_row(user_id: str, profile: Profile, goal: Goal, points: int, streak_days: int) -> Member:
    """This user's public row on the leaderboard (never their plan or timetable)."""
    return Member(user_id, profile.name, (profile.name[:2] or "ME").upper(), goal.hobby, goal.level, points,
                  streak_days, profile.city, profile.show_on_leaderboard)


class AppState(rx.State):
    # False until load() has filled in the data; pages show skeletons until then.
    ready: bool = False
    today_iso: str = ""
    tz_offset: int = 0  # the browser's minutes behind UTC (JS getTimezoneOffset)
    origin: str = ""  # the address the browser opened, for the calendar feed link
    client_synced: bool = False

    # The signed-in account. The browser holds only a random session token
    # (a cookie); the user id stays on the server (backend-only var).
    session_token: str = rx.Cookie("", name="hl_session", max_age=store.SESSION_DAYS * 86400, same_site="lax",
                                   secure=SECURE_COOKIE)
    _user_id: str = ""
    account_email: str = ""
    is_demo: bool = False
    account_open: bool = False

    # Kept in the browser, so the choice survives a reload.
    lang: str = rx.LocalStorage("en", name="hl_lang", sync=True)
    tutorial_seen: str = rx.LocalStorage("", name="hl_tutorial_seen")

    # Saved with the account: what the assistant learned and both calendar links.
    habits_json: str = ""
    feed_token: str = ""
    feed_on: str = ""  # "1" once the Hobby Lifestyle calendar is added
    ical_url: str = ""  # the user's own calendar (secret iCal address)
    requested: list[str] = []  # people you sent a connect request to
    tutorial_step: int = 0
    tutorial_open: bool = False

    # Scoring and streak rules, set by the admin (project5/rules.py).
    rules: Rules = Rules()

    profile: Profile = Profile("", "Moderate", 45, [], [])
    goal: Goal = Goal("Guitar", "", "Beginner", "", "")
    plan_weeks: int = 0
    milestones: list[Milestone] = []
    sessions: list[Session] = []
    resources: list[Resource] = []
    practice_days: list[str] = []  # days the daily practice was done
    history_days: list[str] = []  # active days from earlier goals (keeps the streak across goals)

    members: list[Member] = []
    rooms: list[ChatRoom] = []
    messages: list[ChatMessage] = []

    earlier_points: int = 0
    goals_completed: int = 0
    subscription: str = "Basic"

    # The streak pop-up and the "streak extended" celebration.
    streak_open: bool = False
    streak_month: str = ""  # "YYYY-MM" on screen in the pop-up ("" = this month)
    celebrate: bool = False
    celebrate_from: int = 0

    # The user's own calendar: busy minutes per day, and when it was last read.
    busy: dict[str, list[list[int]]] = {}
    calendar_synced_at: float = 0.0
    calendar_status: str = ""  # shown on Profile
    calendar_syncing: bool = False
    _quiet_sync: bool = False  # automatic syncs on page load fail without a pop-up

    # ---------- loading ----------

    @rx.event
    def load(self):
        """Runs on every page: checks the sign-in, loads the account once, refreshes shared data."""
        self.rules = scoring.load()  # the admin may have changed them
        user = store.session_user(self.session_token)
        if user is None:  # signed out here or on another device, or the session expired
            if self.ready or self.session_token:
                self._clear()
            return rx.redirect("/login")
        if not self.ready or user.id != self._user_id:
            self._open_account(user, dt.date.today())
        else:
            self._refresh_shared()
        path = self.router.page.path
        if not self.goal.target and path not in SETUP_ROUTES:
            return rx.redirect("/onboarding" if not self.profile.free_slots else "/goal")
        # Ask the browser for its own date, time zone and address.
        return rx.call_script(
            "[new Date().toLocaleDateString('sv'), new Date().getTimezoneOffset(), window.location.origin]",
            callback=AppState.client_info,
        )

    @rx.event
    def client_info(self, info: list | None):
        try:
            day, offset, origin = str(info[0]), int(info[1]), str(info[2])
            local = dt.date.fromisoformat(day)
        except (TypeError, ValueError, IndexError):
            return None
        self.tz_offset, self.origin = offset, origin
        if not self.client_synced:
            self.client_synced = True
            self.today_iso = local.isoformat()  # a day starts at the user's own midnight
        elif local.isoformat() > self.today_iso:
            self.today_iso = local.isoformat()  # midnight passed while the app was open: a new day
        if not self.feed_token:
            self.feed_token = secrets.token_urlsafe(18)
        self._save()
        if self.ical_url and dt.datetime.now().timestamp() - self.calendar_synced_at > CALENDAR_SYNC_MINUTES * 60:
            self._quiet_sync = True
            return AppState.sync_calendar
        return None

    def _now(self) -> dt.datetime:
        """The user's wall-clock time (their time zone, from the browser)."""
        return dt.datetime.now(dt.UTC).replace(tzinfo=None) - dt.timedelta(minutes=self.tz_offset)

    # ---------- the account ----------

    def _open_account(self, user: store.User, today: dt.date):
        """Fills the state from the saved account (a new account starts empty)."""
        data = user.data
        self._user_id, self.account_email, self.is_demo = user.id, user.email, user.is_demo
        self.today_iso = today.isoformat()
        try:
            self.profile = store.profile_from(data["profile"])
            self.goal = store.goal_from(data["goal"])
        except (KeyError, TypeError):
            self.profile = Profile(user.name, "Moderate", 45, [], [])
            self.goal = Goal("Guitar", "", "Beginner", "", "")
            data = {}
        self.plan_weeks = int(data.get("plan_weeks", 0))
        self.milestones = store.milestones_from(data.get("milestones", []))
        self.sessions = store.sessions_from(data.get("sessions", []))
        self.resources = store.resources_from(data.get("resources", []))
        self.practice_days = list(data.get("practice_days", []))
        self.history_days = list(data.get("history_days", []))
        self.earlier_points = int(data.get("earlier_points", 0))
        self.goals_completed = int(data.get("goals_completed", 0))
        self.subscription = str(data.get("subscription", "Basic"))
        self.habits_json = str(data.get("habits", ""))
        self.feed_token = str(data.get("feed_token", ""))
        self.feed_on = str(data.get("feed_on", ""))
        self.ical_url = str(data.get("ical_url", ""))
        self.requested = list(data.get("requested", []))
        self.ready = True
        self._refresh_shared()
        if not self.tutorial_seen and self.goal.target:
            self.tutorial_open = True

    def _progress(self) -> dict:
        """Everything saved for the account, as plain JSON."""
        return {
            "profile": store.to_json(self.profile), "goal": store.to_json(self.goal),
            "plan_weeks": self.plan_weeks, "milestones": store.to_json(self.milestones),
            "sessions": store.to_json(self.sessions), "resources": store.to_json(self.resources),
            "practice_days": self.practice_days, "history_days": self.history_days,
            "earlier_points": self.earlier_points, "goals_completed": self.goals_completed,
            "subscription": self.subscription, "habits": self.habits_json, "feed_token": self.feed_token,
            "feed_on": self.feed_on, "ical_url": self.ical_url, "requested": self.requested,
        }

    def _save(self):
        """Saves the account and rewrites the live calendar; called after every change."""
        if not self._user_id:
            return
        self._publish_feed()
        row = board_row(self._user_id, self.profile, self.goal, self.points, self.streak) if self.goal.target \
            else Member(self._user_id, self.profile.name, "", "", "", 0, 0, "", False)
        store.save_progress(self._user_id, self._progress(), row)

    def _refresh_shared(self):
        """The leaderboard and rooms: sample people plus everyone who signed up."""
        self.members = [*seed.members(), *store.board_members(exclude=self._user_id)]
        self.rooms = [r for r in seed.rooms() if r.hobby == self.goal.hobby]

    @rx.event
    def set_account_open(self, value: bool):
        self.account_open = value

    def _clear(self):
        """Forgets the account in this browser tab (all states), keeping language and tour."""
        root = self
        while type(root) is not AppState:
            root = root.parent_state
        lang, seen = root.lang, root.tutorial_seen
        root.reset()  # also clears the session cookie
        root.lang, root.tutorial_seen = lang, seen

    @rx.event
    def sign_out(self):
        store.end_session(self.session_token)
        self._clear()
        return rx.redirect("/login")

    @rx.event
    def delete_account(self):
        if self._user_id:
            if self.feed_token:
                remove_feed(self.feed_token)
            store.delete_user(self._user_id)
        self._clear()
        return [rx.redirect("/login"), rx.toast(self._t("Your account and everything in it was deleted."))]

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
        self._save()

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

    # ---------- points ----------

    def _active_days(self) -> set[str]:
        days = {s.date for s in self.sessions if s.status == "done"}
        return days | set(self.practice_days) | set(self.history_days)

    @rx.var
    def points(self) -> int:
        done = sum(session_points(s, self.rules) for s in self.sessions if s.status == "done")
        return self.earlier_points + done + self.rules.practice_points * len(self.practice_days)

    @rx.var
    def level(self) -> int:
        return scoring.level(self.points, self.rules)[0]

    @rx.var
    def level_progress(self) -> int:
        """Percent of the way to the next level."""
        _, into, need = scoring.level(self.points, self.rules)
        return round(into * 100 / need)

    @rx.var
    def points_to_next_level(self) -> int:
        _, into, need = scoring.level(self.points, self.rules)
        return need - into

    # ---------- the streak ----------

    def _streak(self) -> streak.StreakInfo:
        return streak.compute(self._active_days(), parse_day(self.today_iso), self.rules.freezes_per_week)

    @rx.var
    def streak(self) -> int:
        """Days in a row with something done; freezes cover missed days (agents/streak.py)."""
        return self._streak().count

    @rx.var
    def today_done(self) -> bool:
        return self.today_iso in self._active_days()

    @rx.var
    def freezes_left(self) -> int:
        return self._streak().freezes_left

    @rx.var
    def freeze_slots(self) -> list[bool]:
        """One entry per freeze this week: True while still unused."""
        left = self.freezes_left
        return [i < left for i in range(self.rules.freezes_per_week)]

    @rx.var
    def longest_streak(self) -> int:
        return self._streak().longest

    @rx.var
    def frozen_recently(self) -> bool:
        return self._streak().frozen_recently

    @rx.var
    def streak_label(self) -> str:
        return plural(self.streak, self.lang, ("day", "days"), ("день", "дня", "дней"))

    @rx.var
    def streak_hero_label(self) -> str:
        """'day streak' under the big number (Russian: 'дней подряд')."""
        return plural(self.streak, self.lang, ("day streak", "day streak"),
                      ("день подряд", "дня подряд", "дней подряд"))

    @rx.var
    def streak_week(self) -> list[DayCell]:
        today = parse_day(self.today_iso)
        letters = {"en": ("Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"), "ru": ("Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс")}
        info = self._streak()
        return [DayCell(iso, letters[self.lang][i], state, iso == self.today_iso)
                for i, (iso, state) in enumerate(streak.week(info, today))]

    def _shown_month(self) -> tuple[int, int]:
        if self.streak_month:
            year, month = map(int, self.streak_month.split("-"))
            return year, month
        today = parse_day(self.today_iso)
        return today.year, today.month

    @rx.var
    def streak_calendar(self) -> list[DayCell]:
        year, month = self._shown_month()
        cells = streak.month(self._streak(), year, month, parse_day(self.today_iso))
        kept = (streak.DONE, streak.FROZEN)

        def band(i: int) -> str:
            if cells[i][1] not in kept:
                return ""
            left = i % 7 > 0 and cells[i - 1][1] in kept
            right = i % 7 < 6 and i + 1 < len(cells) and cells[i + 1][1] in kept
            return {(False, False): "solo", (False, True): "start", (True, False): "end"}.get((left, right), "mid")

        return [DayCell(iso, str(int(iso[-2:])) if iso else "", state, iso == self.today_iso, band(i))
                for i, (iso, state) in enumerate(cells)]

    @rx.var
    def streak_month_title(self) -> str:
        year, month = self._shown_month()
        return f"{MONTHS_LONG[self.lang][month - 1]} {year}"

    @rx.var
    def streak_month_days(self) -> int:
        """Days with something done in the month on screen."""
        return sum(1 for c in self.streak_calendar if c.status == streak.DONE)

    @rx.var
    def streak_month_frozen(self) -> int:
        return sum(1 for c in self.streak_calendar if c.status == streak.FROZEN)

    @rx.var
    def streak_can_go_forward(self) -> bool:
        today = parse_day(self.today_iso)
        return self._shown_month() < (today.year, today.month)

    @rx.event
    def open_streak(self):
        self.streak_month = ""
        self.streak_open = True

    @rx.event
    def set_streak_open(self, value: bool):
        self.streak_open = value

    @rx.event
    def shift_streak_month(self, months: int):
        year, month = self._shown_month()
        index = year * 12 + month - 1 + months
        today = parse_day(self.today_iso)
        if (index // 12, index % 12 + 1) > (today.year, today.month):
            return
        self.streak_month = f"{index // 12:04d}-{index % 12 + 1:02d}"

    @rx.event
    def close_celebration(self):
        self.celebrate = False

    def _after_activity(self, was_done: bool, before: int):
        """Fire up the celebration when this was the first thing done today."""
        if not was_done and self.today_done:
            self.celebrate_from = before
            self.celebrate = True

    @rx.var
    def practice_done_today(self) -> bool:
        return self.today_iso in self.practice_days

    # ---------- what the assistant learned ----------

    def _log(self, kind: str, date: str = "", start: str = "", minutes: int = 0):
        events, notes = habits.load(self.habits_json)
        if date and start:
            weekday, hour = dt.date.fromisoformat(date).weekday(), to_minutes(start) // 60
        else:
            now = self._now()
            weekday, hour = now.weekday(), now.hour
        events.append(habits.Event(kind, weekday, hour, minutes))
        self.habits_json = habits.dump(events, notes)

    def _habit_events(self) -> list[habits.Event]:
        return habits.load(self.habits_json)[0]

    @rx.var
    def habit_notes(self) -> list[str]:
        return habits.load(self.habits_json)[1]

    @rx.var
    def habit_findings(self) -> list[str]:
        out = []
        for template, values in habits.findings(habits.load(self.habits_json)[0]):
            shown = {k: (DAYS_LONG[self.lang][DAYS.index(v)] if k == "day" else self._t(v) if isinstance(v, str) else v)
                     for k, v in values.items()}
            out.append(self._t(template).format(**shown))
        return out

    @rx.event
    def forget_habits(self):
        self.habits_json = habits.dump([], [])
        self._save()
        return rx.toast(self._t("Cleared. The assistant starts learning again from now."))

    @rx.event
    def forget_note(self, note: str):
        events, notes = habits.load(self.habits_json)
        self.habits_json = habits.dump(events, [n for n in notes if n != note])
        self._save()

    # ---------- the coach line on Today ----------

    def _hours_left(self) -> float:
        now = self._now()
        midnight = dt.datetime.combine(now.date() + dt.timedelta(days=1), dt.time())
        return (midnight - now).total_seconds() / 3600

    @rx.var
    def coach(self) -> Coach:
        info = self._streak()
        n, lang = info.count, self.lang
        days = plural(n, lang, ("day", "days"), ("день", "дня", "дней"))
        today_list = sorted((s for s in self.sessions if s.date == self.today_iso and s.status == "planned"),
                            key=lambda s: s.start)
        if not info.today_done:
            if today_list:
                s = today_list[0]
                odds = habits.follow_through(self._habit_events(), dt.date.fromisoformat(s.date).weekday(),
                                             to_minutes(s.start) // 60)
                if odds < 0.45:
                    return Coach("Lightning", self._t("This slot is often a struggle"), self._t(
                        "{title} at {time} tends to slip for you. If today gets busy, the {minutes}-minute "
                        "practice still keeps your {count}-day streak.").format(
                        title=self._t(s.title), time=s.start, minutes=self.rules.practice_minutes, count=n), "risk")
                return Coach("Fire", self._t("Keep the fire going"), self._t(
                    "{title} at {time} keeps your streak alive. You have done this {count} {days} in a row.").format(
                    title=self._t(s.title), time=s.start, count=n, days=days), "info")
            if n > 0:
                return Coach("Fire", self._t("Keep the fire going"), self._t(
                    "No session today. A {minutes}-minute practice keeps your {count}-day streak.").format(
                    minutes=self.rules.practice_minutes, count=n), "info")
            return Coach("Sparkle", self._t("Start a new streak"), self._t(
                "Do one small thing today: a {minutes}-minute practice is enough.").format(
                minutes=self.rules.practice_minutes), "info")
        if info.frozen_recently:
            return Coach("Snowflake", self._t("A freeze saved your streak"), self._t(
                "Yesterday was covered by a streak freeze. {left} left this week, refilled on Monday.").format(
                left=info.freezes_left), "good")
        for milestone in (365, 100, 50, 30, 14, 7):
            if n == milestone:
                return Coach("Trophy", self._t("{count}-day streak!").format(count=n), self._t(
                    "That is a real habit now. Few people get this far."), "good")
        return Coach("CheckCircle", self._t("Today counts"), self._t(
            "Day {count} done. Come back tomorrow to keep it going.").format(count=n), "good")

    # ---------- other derived numbers ----------

    @rx.var
    def practice_minutes(self) -> int:
        return self.rules.practice_minutes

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
        # Web results are already in the user's language; only the built-in list is translated.
        return [ResourceView(self._t(r.kind), r.source, r.title if r.url else self._t(r.title), r.url, r.note)
                for r in self.resources]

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
        return [to_view(s, today, self.lang, self.rules) for s in sorted(found, key=lambda s: s.start)]

    @rx.var
    def next_session(self) -> list[SessionView]:
        """The next planned session after today (a list so the UI can use foreach)."""
        later = [s for s in self.sessions if s.date > self.today_iso and s.status == "planned"]
        if not later:
            return []
        first = min(later, key=lambda s: (s.date, s.start))
        return [to_view(first, parse_day(self.today_iso), self.lang, self.rules)]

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
        was_done, before = self.today_done, self.streak
        session.status = "done"
        session.reminder = False
        self._log("done", session.date, session.start, session.minutes)
        self._after_activity(was_done, before)
        self._save()
        points = session_points(session, self.rules)
        # Goal reached: every session that was not skipped is done.
        if all(s.status in ("done", "skipped") for s in self.sessions):
            self.goals_completed += 1
            self.earlier_points += self.rules.goal_points
            self._save()
            return self._t("Goal reached: {goal}. +{points} points.").format(
                goal=self._t(self.goal.target), points=self.rules.goal_points)
        self._save()
        if self.streak > before:
            return self._t("+{points} points. Streak: {days} {label}.").format(
                points=points, days=self.streak, label=self.streak_label)
        return self._t("+{points} points. {title} done.").format(points=points, title=self._t(session.title))

    @rx.event
    def toggle_done(self, session_id: str):
        session = self._find(session_id)
        if session is None:
            return rx.toast.error(self._t("That session no longer exists."))
        if session.status == "done":
            session.status = "planned"
            self._save()
            return None
        message = self.complete(session_id)
        return None if self.celebrate else rx.toast.success(message)  # the celebration already says it

    def practice(self) -> str:
        """The daily practice: keeps the streak on days without a session."""
        if self.today_iso in self.practice_days:
            return self._t("Daily practice is already done today.")
        was_done, before = self.today_done, self.streak
        self.practice_days = [*self.practice_days, self.today_iso]
        self._log("practice", minutes=self.rules.practice_minutes)
        self._after_activity(was_done, before)
        self._save()
        return self._t("+{points} points. Streak: {days} {label}.").format(
            points=self.rules.practice_points, days=self.streak, label=self.streak_label)

    @rx.event
    def toggle_practice(self):
        if self.today_iso in self.practice_days:
            self.practice_days = [d for d in self.practice_days if d != self.today_iso]
            self._save()
            return None
        message = self.practice()
        return None if self.celebrate else rx.toast.success(message)

    def skip(self, session_id: str) -> str:
        session = self._find(session_id)
        if session is None:
            return self._t("That session no longer exists.")
        session.status = "skipped"
        session.reminder = False
        self._log("skip", session.date, session.start, session.minutes)
        self._save()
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
            self._save()

    def move_session(self, session_id: str, date: str, start: str, minutes: int):
        session = self._find(session_id)
        if session is None:
            return
        self._log("move", session.date, session.start, session.minutes)
        session.date = date
        session.start = start
        session.minutes = minutes
        session.status = "planned"
        self.sessions = sorted(self.sessions, key=lambda s: (s.date, s.start))
        self._save()

    @rx.event
    def set_reminder(self, session_id: str, enabled: bool):
        session = self._find(session_id)
        if session is not None:
            session.reminder = enabled
            self._save()

    @rx.event
    def choose_subscription(self, name: str):
        self.subscription = name
        self._save()
        return rx.toast.success(self._t("{plan} is now your plan.").format(plan=self._t(name)))

    # ---------- the Hobby Lifestyle calendar (a live feed) ----------

    def _busy(self) -> dict[str, list[tuple[int, int]]]:
        return {d: [(a, b) for a, b in v] for d, v in self.busy.items()}

    def _feed_events(self) -> list[dict]:
        today = parse_day(self.today_iso)
        since = (today - dt.timedelta(days=7)).isoformat()
        events = []
        session_days = set()
        for s in self.sessions:
            if s.status == "skipped" or s.date < since:
                continue
            view = to_view(s, today, self.lang, self.rules)
            title = view.title if s.status == "planned" else f"{self._t('Done')}: {view.title}"
            session_days.add(s.date)
            events.append({"id": s.id, "uid": f"{self.goal.start_date}-{s.id}", "title": title,
                           "details": f"{view.detail}\n{view.resource}", "date": s.date, "start": s.start,
                           "minutes": s.minutes, "reminder": s.reminder and s.status == "planned"})
        # Rest days get a short streak check-in a few hours before midnight.
        hour = 24 - self.rules.risk_hours
        for offset in range(14):
            day = today + dt.timedelta(days=offset)
            iso = day.isoformat()
            if iso in session_days or (offset == 0 and self.today_done):
                continue
            events.append({"id": "streak", "uid": f"streak-{iso}", "title": self._t("Keep your streak"),
                           "details": self._t("Ten minutes of anything for your hobby. Keeps the streak on rest days."),
                           "date": iso, "start": f"{hour:02d}:00", "minutes": 15, "reminder": True})
        return events

    def _publish_feed(self):
        """Rewrite the Hobby Lifestyle calendar feed (calendar apps fetch it again on their own)."""
        if not self.feed_token or self.feed_on != "1":
            return
        try:
            write_feed(self.feed_token, plan_ics(self._feed_events(), "Hobby Lifestyle", live=True))
        except (OSError, ValueError) as error:
            log.warning("Calendar feed error: %r", error)

    @rx.var
    def feed_url(self) -> str:
        base = os.getenv("PUBLIC_URL", "").strip().rstrip("/") or self.origin
        return f"{base}/calendar/{self.feed_token}.ics" if self.feed_token and base else ""

    @rx.var
    def feed_links(self) -> dict[str, str]:
        return subscribe_links(self.feed_url) if self.feed_url else {"google": "", "webcal": ""}

    @rx.var
    def feed_is_local(self) -> bool:
        """Google fetches the feed from its own servers, so it cannot reach localhost."""
        url = self.feed_url
        return "://localhost" in url or "://127.0.0.1" in url or "://192.168." in url or "://10." in url

    @rx.event
    def add_calendar(self):
        if not self.feed_token:
            self.feed_token = secrets.token_urlsafe(18)
        self.feed_on = "1"
        self._save()
        return rx.redirect(self.feed_links["google"], is_external=True)

    @rx.event
    def add_calendar_apple(self):
        if not self.feed_token:
            self.feed_token = secrets.token_urlsafe(18)
        self.feed_on = "1"
        self._save()
        return rx.redirect(self.feed_links["webcal"], is_external=True)

    @rx.event
    def copy_feed(self):
        if not self.feed_token:
            self.feed_token = secrets.token_urlsafe(18)
        self.feed_on = "1"
        self._save()
        return [rx.set_clipboard(self.feed_url), rx.toast.success(self._t("Calendar address copied."))]

    @rx.event
    def stop_calendar(self):
        """Turn the feed off and give it a new address, so the old one stops working."""
        remove_feed(self.feed_token)  # the old address stops working
        self.feed_on = ""
        self.feed_token = secrets.token_urlsafe(18)
        self._save()
        return rx.toast(self._t("The Hobby Lifestyle calendar stopped updating. Remove it in Google Calendar."))

    @rx.event
    def export_calendar(self):
        """One-off download of the upcoming sessions (for calendars that cannot subscribe)."""
        today = parse_day(self.today_iso)
        events = []
        for s in self.sessions:
            if s.status != "planned" or s.date < self.today_iso:
                continue
            view = to_view(s, today, self.lang, self.rules)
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

    # ---------- plan health check ----------

    def _health_args(self):
        return self.profile, self.goal, parse_day(self.today_iso), self._busy(), self._habit_events()

    @rx.var
    def health(self) -> list[HealthView]:
        """Problems in the plan and progress, most urgent first (agents/health.py)."""
        if not self.ready or not self.goal.target or not self.today_iso:
            return []
        profile, goal, today, busy, events = self._health_args()
        return [HealthView(i.kind, i.severity, self._t(i.text).format(**i.values), self._t(i.fix))
                for i in health.check(profile, goal, self.sessions, today, busy, events)]

    @rx.event
    def fix_health(self, kind: str):
        profile, goal, today, busy, events = self._health_args()
        sessions = copy.deepcopy(self.sessions)
        changed = health.fix(kind, profile, goal, sessions, today, busy, events)
        return self._after_fix(sessions, changed)

    @rx.event
    def fix_all_health(self):
        profile, goal, today, busy, events = self._health_args()
        sessions = copy.deepcopy(self.sessions)
        changed = health.fix_all(profile, goal, sessions, today, busy, events)
        return self._after_fix(sessions, changed)

    def _after_fix(self, sessions: list[Session], changed: int):
        if not changed:
            return rx.toast(self._t("No free time left to fix that. Add free slots in your profile."))
        self.sessions = sessions
        self._save()
        return rx.toast.success(self._t("Fixed. {count} sessions changed.").format(count=changed))

    # ---------- the user's own calendar (busy times) ----------

    @rx.event
    def connect_calendar(self, form: dict):
        url = str(form.get("ical", "")).strip()
        if not looks_like_ical_url(url):
            return rx.toast.error(self._t("Paste the secret address in iCal format (it starts with https://)."))
        self.ical_url = url
        self.calendar_synced_at = 0.0
        self._save()
        return AppState.sync_calendar

    @rx.event
    def disconnect_calendar(self):
        self.ical_url = ""
        self.busy = {}
        self.calendar_status = ""
        self._save()
        return rx.toast(self._t("Your calendar is disconnected."))

    @rx.event(background=True)
    async def sync_calendar(self):
        async with self:
            if self.calendar_syncing or not self.ical_url:
                return
            self.calendar_syncing = True
            url, today = self.ical_url, parse_day(self.today_iso)
            quiet, self._quiet_sync = self._quiet_sync, False
        try:
            busy = await fetch_busy(url, today, 28)
        except Exception as exc:  # network, bad address, not a calendar
            log.warning("Calendar sync error: %r", exc)
            busy = None
        async with self:
            self.calendar_syncing = False
            if busy is None:
                error = self._t("Could not read that calendar. Check the address and try again.")
                self.calendar_status = error
                toast = None if quiet else rx.toast.error(error)
            else:
                self.busy = {d: [[a, b] for a, b in v] for d, v in busy.items()}
                self.calendar_synced_at = dt.datetime.now().timestamp()
                changes = fit_around_busy(self.profile, self.sessions, busy, today, self._habit_events())
                self.sessions = list(self.sessions)
                self._save()
                count = sum(len(v) for v in busy.values())
                self.calendar_status = self._t("Synced at {time}. Busy times in the next 4 weeks: {count}.").format(
                    time=self._now().strftime("%H:%M"), count=count)
                if changes:
                    toast = rx.toast.success(self._t(
                        "Your calendar changed, so sessions moved to free times: {count}.").format(count=len(changes)))
                else:
                    toast = None if quiet else rx.toast.success(
                        self._t("Calendar synced. Your plan already fits around it."))
        if toast is not None:
            yield toast
