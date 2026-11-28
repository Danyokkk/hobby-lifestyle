"""GoalState: the 'new goal' form and the three helpers building the plan."""

from __future__ import annotations

import asyncio
import copy
import datetime as dt
import logging

import reflex as rx

from project5.agents import plan_goal, validate_goal
from project5.agents.planner import monday_of
from project5.models import AgentStep, Goal
from project5.state.app import AppState, parse_day

log = logging.getLogger(__name__)

EXAMPLE_TARGETS = {
    "Guitar": "Play 5 songs on guitar",
    "Running": "Run 5 km without stopping",
    "Drawing": "Draw a portrait from life",
    "Chess": "Reach 1200 rating on Lichess",
}


class GoalState(AppState):
    hobby: str = "Guitar"
    target: str = ""
    level: str = "Beginner"
    deadline: str = ""
    error: str = ""
    building: bool = False
    steps: list[AgentStep] = []
    finished: bool = False
    working: str = ""  # what the helpers are doing right now
    run_info: str = ""  # "AI planner · 2 drafts · 48 s · $0.004"
    form_key: int = 0  # bumped when the server sets the typed fields (example, reset), so they show it

    @rx.var
    def target_placeholder(self) -> str:
        return self._t(EXAMPLE_TARGETS.get(self.hobby, ""))

    @rx.var
    def min_deadline(self) -> str:
        return (parse_day(self.today_iso) + dt.timedelta(days=7)).isoformat()

    @rx.var
    def max_deadline(self) -> str:
        return (parse_day(self.today_iso) + dt.timedelta(weeks=16)).isoformat()

    @rx.event
    def start_form(self):
        """Reset the form each time the page opens; suggest a 2-month deadline."""
        self.error = ""
        self.steps = []
        self.finished = False
        self.building = False
        self.working = ""
        if not self.deadline:
            self.deadline = (parse_day(self.today_iso) + dt.timedelta(weeks=8)).isoformat()
        self.form_key += 1

    @rx.event
    def set_hobby(self, value: str):
        self.hobby = value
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

    @rx.event
    def use_example(self):
        self.target = self._t(EXAMPLE_TARGETS.get(self.hobby, ""))
        self.error = ""
        self.form_key += 1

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
                hobby=self.hobby,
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
        if result.engine != "ai":
            return self._t("Built-in planner")
        parts = [self._t("AI planner"), self._t("{count} drafts").format(count=result.rounds)
                 if result.rounds != 1 else self._t("1 draft"), f"{result.seconds:.0f} s"]
        if result.cost:
            parts.append(f"${result.cost:.4f}")
        return " · ".join(parts)
