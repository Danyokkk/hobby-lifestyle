"""GoalState: the 'new goal' form and the three helpers building the plan."""

from __future__ import annotations

import asyncio
import datetime as dt

import reflex as rx

from project5.agents import make_plan, validate_goal
from project5.agents.planner import monday_of
from project5.models import AgentStep, Goal
from project5.state.app import AppState, parse_day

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
        if not self.deadline:
            self.deadline = (parse_day(self.today_iso) + dt.timedelta(weeks=8)).isoformat()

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

    @rx.event
    async def build(self):
        """Run Researcher -> Planner -> Connector and show each step as it lands."""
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
        self.building = True
        yield rx.scroll_to("helpers")

        result = make_plan(self.profile, goal, self.members, today, self.lang)
        if not result.ok or result.plan is None:
            self.building = False
            self.error = self._t(result.error)
            return

        # Reveal the helpers one by one so the user can follow what happened.
        for step in result.steps:
            self.steps.append(step)
            yield
            await asyncio.sleep(0.35)

        plan = result.plan
        # Keep the points already earned: they stay yours when the plan changes.
        self.earlier_points = self.points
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
        self.building = False
        self.finished = True
        self.target = ""
        yield rx.toast.success(self._t("Your {weeks}-week plan is ready.").format(weeks=plan.weeks))
