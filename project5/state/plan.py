"""PlanState: the week / month timetable, reminders, and moving sessions."""

from __future__ import annotations

import dataclasses
import datetime as dt

import reflex as rx

from project5.agents.connector import suggest_people
from project5.agents.planner import monday_of, open_slots
from project5.i18n import DAYS_SHORT, MONTHS_LONG, MONTHS_SHORT
from project5.models import Goal, Member
from project5.state.app import AppState, SessionView, day_label, end_time, parse_day, to_view


@dataclasses.dataclass
class DayView:
    iso: str
    name: str  # "Mon"
    number: int  # 16
    is_today: bool
    sessions: list[SessionView]


@dataclasses.dataclass
class MonthCell:
    iso: str
    number: int
    in_month: bool
    is_today: bool
    planned: int
    done: int


@dataclasses.dataclass
class MoveOption:
    value: str  # "2026-11-16|18:30|60", sent back when chosen
    label: str  # "Mon 16 Nov, 18:30-19:30"


@dataclasses.dataclass
class ReminderView:
    session_id: str
    title: str
    when: str  # when the notification fires
    session_time: str
    enabled: bool


class PlanState(AppState):
    view: str = "week"  # "week" | "month" | "reminders"
    shown_monday: str = ""  # Monday of the week on screen ("" = this week)
    shown_month: str = ""  # first day of the month on screen ("" = this month)
    open_session_id: str = ""  # the session in the action sheet
    move_choice: str = ""

    @rx.event
    def set_view(self, view: str | list[str]):
        self.view = view if isinstance(view, str) else view[0]

    # ---------- week ----------

    def _monday(self) -> dt.date:
        if self.shown_monday:
            return dt.date.fromisoformat(self.shown_monday)
        return monday_of(parse_day(self.today_iso))

    @rx.event
    def shift_week(self, weeks: int):
        self.shown_monday = (self._monday() + dt.timedelta(weeks=weeks)).isoformat()

    @rx.event
    def this_week(self):
        self.shown_monday = ""
        self.shown_month = ""

    @rx.var
    def week_title(self) -> str:
        monday = (
            dt.date.fromisoformat(self.shown_monday)
            if self.shown_monday
            else monday_of(parse_day(self.today_iso))
        )
        sunday = monday + dt.timedelta(days=6)
        start = dt.date.fromisoformat(self.goal.start_date) if self.goal.start_date else monday
        week = (monday - start).days // 7 + 1
        months = MONTHS_SHORT[self.lang]
        span = f"{monday.day} {months[monday.month - 1]} - {sunday.day} {months[sunday.month - 1]}"
        if 1 <= week <= self.plan_weeks:
            return self._t("Week {week} of {weeks}").format(week=week, weeks=self.plan_weeks) + f" · {span}"
        return span

    @rx.var
    def week_milestone(self) -> str:
        monday = (
            dt.date.fromisoformat(self.shown_monday)
            if self.shown_monday
            else monday_of(parse_day(self.today_iso))
        )
        start = dt.date.fromisoformat(self.goal.start_date) if self.goal.start_date else monday
        week = (monday - start).days // 7 + 1
        for milestone in self.milestones:
            if milestone.week == week:
                return self._t(milestone.title)
        return self._t("Outside the plan")

    @rx.var
    def week_days(self) -> list[DayView]:
        today = parse_day(self.today_iso)
        monday = (
            dt.date.fromisoformat(self.shown_monday) if self.shown_monday else monday_of(today)
        )
        days = []
        for offset in range(7):
            date = monday + dt.timedelta(days=offset)
            iso = date.isoformat()
            found = sorted((s for s in self.sessions if s.date == iso), key=lambda s: s.start)
            days.append(
                DayView(
                    iso=iso,
                    name=DAYS_SHORT[self.lang][offset],
                    number=date.day,
                    is_today=date == today,
                    sessions=[to_view(s, today, self.lang) for s in found],
                )
            )
        return days

    # ---------- month ----------

    @rx.event
    def shift_month(self, months: int):
        first = (
            dt.date.fromisoformat(self.shown_month)
            if self.shown_month
            else parse_day(self.today_iso).replace(day=1)
        )
        index = first.year * 12 + first.month - 1 + months
        self.shown_month = dt.date(index // 12, index % 12 + 1, 1).isoformat()

    @rx.event
    def open_week_of(self, iso: str):
        """Tapping a day in the month view jumps to that week."""
        self.shown_monday = monday_of(dt.date.fromisoformat(iso)).isoformat()
        self.view = "week"

    @rx.var
    def month_title(self) -> str:
        first = (
            dt.date.fromisoformat(self.shown_month)
            if self.shown_month
            else parse_day(self.today_iso).replace(day=1)
        )
        return f"{MONTHS_LONG[self.lang][first.month - 1]} {first.year}"

    @rx.var
    def month_note(self) -> str:
        """What the shown month holds, so an empty-looking month is explained (the plan may start later)."""
        today = parse_day(self.today_iso)
        first = dt.date.fromisoformat(self.shown_month) if self.shown_month else today.replace(day=1)
        live = [s.date for s in self.sessions if s.status != "skipped"]
        here = sum(1 for d in live if d[:7] == first.isoformat()[:7])
        if here:
            return self._t("Sessions this month: {count}").format(count=here)
        if not live:
            return self._t("No sessions yet. Build a plan with New goal.")
        return self._t("No sessions this month. Your plan runs {first} to {last}: use the arrows.").format(
            first=day_label(min(live), today, self.lang), last=day_label(max(live), today, self.lang))

    @rx.var
    def month_cells(self) -> list[MonthCell]:
        today = parse_day(self.today_iso)
        first = dt.date.fromisoformat(self.shown_month) if self.shown_month else today.replace(day=1)
        start = monday_of(first)
        counts: dict[str, list[int]] = {}
        for s in self.sessions:
            planned_done = counts.setdefault(s.date, [0, 0])
            if s.status != "skipped":
                planned_done[0] += 1
            if s.status == "done":
                planned_done[1] += 1
        cells = []
        for offset in range(42):  # 6 rows x 7 days, like a paper calendar
            date = start + dt.timedelta(days=offset)
            if offset >= 35 and date.month != first.month:
                break
            planned, done = counts.get(date.isoformat(), [0, 0])
            cells.append(
                MonthCell(
                    iso=date.isoformat(),
                    number=date.day,
                    in_month=date.month == first.month,
                    is_today=date == today,
                    planned=planned,
                    done=done,
                )
            )
        return cells

    # ---------- the action sheet: done, skip, move, reschedule ----------

    @rx.event
    def open_session(self, session_id: str):
        self.open_session_id = session_id
        self.move_choice = ""

    @rx.event
    def close_session(self):
        self.open_session_id = ""

    @rx.var
    def open_session_view(self) -> list[SessionView]:
        today = parse_day(self.today_iso)
        return [to_view(s, today, self.lang) for s in self.sessions if s.id == self.open_session_id]

    @rx.var
    def move_options(self) -> list[MoveOption]:
        session = next((s for s in self.sessions if s.id == self.open_session_id), None)
        if session is None:
            return []
        today = parse_day(self.today_iso)
        after = max(today, dt.date.fromisoformat(session.date))
        options = []
        for date, start, available in open_slots(self.profile, self.sessions, after, 14, session.id, self._busy()):
            if date == session.date and start == session.start:
                continue
            minutes = min(session.minutes, available)
            label = f"{day_label(date, today, self.lang)}, {start}-{end_time(start, minutes)}"
            options.append(MoveOption(f"{date}|{start}|{minutes}", label))
        return options[:8]

    @rx.event
    def set_move_choice(self, value: str):
        self.move_choice = value

    @rx.event
    def confirm_move(self):
        if not self.move_choice:
            return rx.toast.error(self._t("Choose a new time first."))
        date, start, minutes = self.move_choice.split("|")
        self.move_session(self.open_session_id, date, start, int(minutes))
        self.open_session_id = ""
        when = day_label(date, parse_day(self.today_iso), self.lang)
        return rx.toast.success(self._t("Moved to {day} at {time}.").format(day=when, time=start))

    @rx.event
    def reschedule_next(self):
        """Move the open session to the first free slot after its current day."""
        session = next((s for s in self.sessions if s.id == self.open_session_id), None)
        if session is None:
            return None
        after = max(parse_day(self.today_iso), dt.date.fromisoformat(session.date) + dt.timedelta(days=1))
        options = open_slots(self.profile, self.sessions, after, 14, session.id, self._busy())
        if not options:
            return rx.toast.error(self._t("No free slot in the next two weeks. Add one in Profile."))
        date, start, available = options[0]
        self.move_session(session.id, date, start, min(session.minutes, available))
        self.open_session_id = ""
        when = day_label(date, parse_day(self.today_iso), self.lang)
        return rx.toast.success(self._t("Moved to {day} at {time}.").format(day=when, time=start))

    @rx.event
    def sheet_done(self):
        session_id = self.open_session_id
        self.open_session_id = ""
        return AppState.toggle_done(session_id)

    @rx.event
    def sheet_delete(self):
        session_id = self.open_session_id
        self.open_session_id = ""
        return AppState.delete_session(session_id)

    confirm_goal_delete: bool = False

    @rx.event
    def set_confirm_goal_delete(self, value: bool):
        self.confirm_goal_delete = value

    @rx.event
    def delete_goal(self):
        """Removes the goal and its whole plan. Points and the streak you earned stay."""
        self.confirm_goal_delete = False
        self.earlier_points = self.points - self.rules.practice_points * len(self.practice_days)
        self.history_days = sorted(set(self.history_days) | {s.date for s in self.sessions if s.status == "done"})
        self.goal = Goal(self.goal.hobby, "", self.goal.level, "", "")
        self.plan_weeks, self.milestones, self.sessions, self.resources = 0, [], [], []
        self._save()
        return [rx.toast.success(self._t("Goal deleted. Your points and streak stay.")), rx.redirect("/goal")]

    @rx.event
    def sheet_skip(self):
        session_id = self.open_session_id
        self.open_session_id = ""
        return AppState.skip_session(session_id)

    # ---------- reminders ----------

    @rx.var
    def reminders(self) -> list[ReminderView]:
        """Notifications for the next 7 days, 15 minutes before each session."""
        today = parse_day(self.today_iso)
        horizon = (today + dt.timedelta(days=7)).isoformat()
        upcoming = sorted(
            (s for s in self.sessions if s.status == "planned" and today.isoformat() <= s.date <= horizon),
            key=lambda s: (s.date, s.start),
        )
        result = []
        for s in upcoming:
            hours, mins = map(int, s.start.split(":"))
            fire = hours * 60 + mins - 15
            result.append(
                ReminderView(
                    session_id=s.id,
                    title=self._t(s.title),
                    when=f"{day_label(s.date, today, self.lang)}, {fire // 60:02d}:{fire % 60:02d}",
                    session_time=f"{s.start}-{end_time(s.start, s.minutes)} · {s.minutes} {self._t('min')}",
                    enabled=s.reminder,
                )
            )
        return result

    # ---------- helper roles summary ----------

    @rx.var
    def suggested_people(self) -> list[Member]:
        return suggest_people(self.goal.hobby, self.goal.level, self.members, limit=3)
