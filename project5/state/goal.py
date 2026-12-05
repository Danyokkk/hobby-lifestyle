"""GoalState: the 'new goal' form and the three helpers building the plan."""

from __future__ import annotations

import asyncio
import copy
import dataclasses
import datetime as dt
import logging

import reflex as rx

from project5.agents import plan_goal, validate_goal
from project5.agents.planner import monday_of
from project5.i18n import DAYS_SHORT, MONTHS_SHORT
from project5.models import HOBBY_NAME_MAX, AgentStep, Goal, clean_hobby
from project5.state.app import AppState, end_time, parse_day

log = logging.getLogger(__name__)

@dataclasses.dataclass
class WeekPreview:
    """One week of the new plan, for the 'how it was spread out' list."""

    label: str  # "Week 1"
    milestone: str
    slots: list[str]  # "Tue 4 Nov · 18:00–18:40"


PREVIEW_WEEKS = 3


class GoalState(AppState):
    hobby: str = ""  # nothing preset: one of ours, or the person's own (own_hobby)
    own_open: bool = False  # "Your own" is chosen: the name field shows
    own_hobby: str = ""  # what they typed there
    target: str = ""
    level: str = ""  # nothing preset: the person picks it
    deadline: str = ""
    error: str = ""
    building: bool = False
    steps: list[AgentStep] = []
    finished: bool = False
    working: str = ""  # what the helpers are doing right now
    run_info: str = ""  # who made the plan: "Written by the AI Planner and checked", or "Built-in planner"
    form_key: int = 0  # bumped when the server sets the typed fields (example, reset), so they show it

    @rx.var
    def target_placeholder(self) -> str:
        return self._t("Write your own goal")

    @rx.var
    def min_deadline(self) -> str:
        return (parse_day(self.today_iso) + dt.timedelta(days=7)).isoformat()

    @rx.var
    def max_deadline(self) -> str:
        return (parse_day(self.today_iso) + dt.timedelta(weeks=16)).isoformat()

    @rx.var
    def plan_session_count(self) -> int:
        return sum(1 for s in self.sessions if s.status == "planned")

    @rx.var
    def plan_range(self) -> str:
        """'Mon 3 Nov to Fri 26 Dec': the first and last practice day."""
        days = sorted(s.date for s in self.sessions if s.status == "planned")
        if not days:
            return ""

        def label(iso: str) -> str:
            day = dt.date.fromisoformat(iso)
            return f"{DAYS_SHORT[self.lang][day.weekday()]} {day.day} {MONTHS_SHORT[self.lang][day.month - 1]}"

        return f"{label(days[0])} – {label(days[-1])}"

    @rx.var
    def plan_preview(self) -> list[WeekPreview]:
        """The first weeks as days and times, so it is plain where the practice landed."""
        out: list[WeekPreview] = []
        for week in range(1, PREVIEW_WEEKS + 1):
            found = sorted((s for s in self.sessions if s.week == week and s.status == "planned"),
                           key=lambda s: (s.date, s.start))
            if not found:
                continue
            milestone = next((self._t(m.title) for m in self.milestones if m.week == week), "")
            slots = []
            for session in found:
                day = dt.date.fromisoformat(session.date)
                name = f"{DAYS_SHORT[self.lang][day.weekday()]} {day.day} {MONTHS_SHORT[self.lang][day.month - 1]}"
                slots.append(f"{name} · {session.start}–{end_time(session.start, session.minutes)}")
            out.append(WeekPreview(f"{self._t('Week')} {week}", milestone, slots))
        return out

    @rx.var
    def plan_has_more(self) -> bool:
        return self.plan_weeks > PREVIEW_WEEKS

    @rx.event
    def start_form(self):
        """Reset the form each time the page opens. Hobby, level and deadline start empty: all personal."""
        self.error = ""
        self.steps = []
        self.finished = False
        self.building = False
        self.working = ""
        self.hobby, self.own_open, self.own_hobby = "", False, ""
        self.level, self.deadline = "", ""
        self.form_key += 1

    @rx.event
    def set_hobby(self, value: str):
        self.hobby, self.own_open = value, False
        self.error = ""

    @rx.event
    def open_own_hobby(self):
        self.own_open = True
        self.hobby = self.own_hobby.strip()
        self.error = ""

    @rx.event
    def set_own_hobby(self, value: str):
        self.own_hobby = value[:HOBBY_NAME_MAX]
        self.hobby = self.own_hobby.strip()
        self.error = ""

    @rx.event
    def set_target(self, value: str):
        self.target = value
        self.error = ""

    @rx.event
    def set_level(self, value: str | list[str]):
        self.level = value if isinstance(value, str) else value[0]

    @rx.event
    def set_deadline(self, value: str):
        self.deadline = value
        self.error = ""

    @rx.event(background=True)
    async def build(self):
        """Run Researcher -> Planner (+ Checker) -> Connector; show each step as it lands.

        A background event, so the page stays live while the model thinks
        and every step appears the moment it happens.
        """
        async with self:
            if self.building:
                return
            today = parse_day(self.today_iso)
            goal = Goal(
                hobby=clean_hobby(self.hobby) or self.hobby.strip(),
                target=self.target.strip(),
                level=self.level,
                start_date=monday_of(today).isoformat(),
                deadline=self.deadline,
            )
            problem = validate_goal(goal, today)
            if problem:
                self.error = self._t(problem)
                return
            self.error = ""
            self.steps = []
            self.finished = False
            self.run_info = ""
            self.building = True
            self.working = self._t("The Researcher is looking for guides...")
            profile, members, lang = copy.deepcopy(self.profile), copy.deepcopy(self.members), self.lang
        yield rx.scroll_to("helpers")

        async def on_step(step: AgentStep):
            async with self:
                self.steps = [*self.steps, step]
            await asyncio.sleep(0.35)  # a beat between steps, so each one can be read

        async def on_status(text: str):
            async with self:
                self.working = text

        try:
            result = await plan_goal(profile, goal, members, today, lang, on_step=on_step, on_status=on_status)
        except Exception as error:  # never leave the page stuck on "Building..."
            log.warning("Planner error: %r", error)
            async with self:
                self.building = False
                self.working = ""
                self.error = self._t("Something went wrong while building the plan. Please try again.")
            return

        async with self:
            self.building = False
            self.working = ""
            if not result.ok or result.plan is None:
                self.error = self._t(result.error)
                return
            plan = result.plan
            # Keep the points already earned: they stay yours when the plan changes.
            self.earlier_points = self.points - self.rules.practice_points * len(self.practice_days)
            # And keep the streak: days done in the old plan stay in the history.
            done_days = {s.date for s in self.sessions if s.status == "done"}
            self.history_days = sorted(set(self.history_days) | done_days)
            # Sessions earlier this week that already passed are not left as "missed".
            for session in plan.sessions:
                if session.date < today.isoformat():
                    session.status = "skipped"
                    session.reminder = False
            self.goal = plan.goal
            self.plan_weeks = plan.weeks
            self.milestones = plan.milestones
            self.sessions = plan.sessions
            self.resources = plan.resources
            self.run_info = self._run_info(result)
            self._save()
            self.finished = True
            self.target = ""
            self.form_key += 1
            weeks = plan.weeks
        yield rx.toast.success(self._t("Your {weeks}-week plan is ready.").format(weeks=weeks))

    def _run_info(self, result) -> str:
        """Who made the plan, in plain words (no model name, no price)."""
        if result.engine != "ai":
            return self._t("Made by the built-in planner and checked by the Checker.")
        return self._t("Written by the AI Planner and checked by the Checker.")
