"""New goal: pick a hobby, a target, a level and a deadline; then watch the
Researcher, Planner and Connector build the plan."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import HOBBY_ICONS, icon
from project5.components.layout import layout
from project5.components.ui import button, chip, error_text, field, link, section, segmented
from project5.models import HOBBIES, LEVELS
from project5.state import GoalState

ROLE_ICONS = {"Researcher": "MagnifyingGlass", "Planner": "CalendarPlus", "Connector": "UsersThree"}


def hobby_picker():
    return rx.el.div(
        *[
            rx.el.button(
                icon(HOBBY_ICONS[h], 18), h,
                class_name="chip", type="button",
                on_click=GoalState.set_hobby(h),
                custom_attrs={"aria-pressed": GoalState.hobby == h},
            )
            for h in HOBBIES
        ],
        class_name="row wrap",
        style={"gap": "8px"},
        role="group",
        custom_attrs={"aria-label": "Hobby"},
    )


def form():
    return rx.el.form(
        field("Hobby", hobby_picker()),
        field(
            "Target",
            rx.el.div(
                rx.el.input(
                    id="target",
                    value=GoalState.target,
                    on_change=GoalState.set_target,
                    placeholder=GoalState.target_placeholder,
                    max_length=80,
                    class_name="input",
                    custom_attrs={"aria-invalid": GoalState.error != ""},
                ),
                chip("Use example", False, on_click=GoalState.use_example),
                class_name="stack",
                style={"gap": "8px", "align-items": "flex-start"},
            ),
            html_for="target",
            hint="Something you can check, like a number of songs or a distance.",
        ),
        field("Current level", segmented([(lvl, lvl) for lvl in LEVELS], GoalState.level, GoalState.set_level,
                                         "Current level")),
        field(
            "Deadline",
            rx.el.input(
                id="deadline",
                type="date",
                value=GoalState.deadline,
                min=GoalState.min_deadline,
                max=GoalState.max_deadline,
                on_change=GoalState.set_deadline,
                class_name="input",
            ),
            html_for="deadline",
            hint="Between 1 and 16 weeks from today.",
        ),
        error_text(GoalState.error),
        button(
            rx.cond(GoalState.building, "Building your plan...", "Build my plan"),
            icon_name="ArrowRight",
            variant="primary",
            size="block",
            type="submit",
            disabled=GoalState.building,
        ),
        on_submit=GoalState.build,
        class_name="stack-lg card",
    )


def trace():
    def step(s):
        return rx.el.div(
            rx.el.span(
                rx.match(s.role, *[(r, icon(i, 20)) for r, i in ROLE_ICONS.items()], icon("Circle", 20)),
                class_name="role-icon",
            ),
            rx.el.div(rx.el.h3(s.role), rx.el.p(s.summary, class_name="small secondary"), class_name="grow"),
            icon("CheckCircle", 20, "fill"),
            class_name="role appear",
        )

    def waiting(name: str):
        return rx.el.div(
            rx.el.span(icon(ROLE_ICONS[name], 20), class_name="role-icon"),
            rx.el.div(rx.el.h3(name), rx.el.div(class_name="skel", style={"width": "70%", "height": "12px",
                                                                         "margin-top": "6px"}), class_name="grow"),
            class_name="role",
        )

    return rx.cond(
        GoalState.building | GoalState.finished,
        section(
            "Your helpers",
            rx.el.div(
                rx.foreach(GoalState.steps, step),
                rx.cond(GoalState.building & (GoalState.steps.length() < 1), waiting("Researcher")),
                rx.cond(GoalState.building & (GoalState.steps.length() < 2), waiting("Planner")),
                rx.cond(GoalState.building & (GoalState.steps.length() < 3), waiting("Connector")),
                class_name="list",
                custom_attrs={"aria-live": "polite"},
            ),
            rx.cond(
                GoalState.finished,
                rx.el.div(
                    rx.el.p(icon("CheckCircle", 18, "fill"), "Plan ready: ", GoalState.goal.target,
                            class_name="row", style={"gap": "8px", "font-weight": "500"}),
                    link("/plan", "See the timetable", icon("ArrowRight", 18), class_name="btn btn-primary"),
                    class_name="soft stack",
                ),
            ),
            id="helpers",
        ),
    )


def goal_page() -> rx.Component:
    return layout(
        "plan",
        rx.el.header(
            rx.el.div(
                rx.el.p("Skill goal planner", class_name="eyebrow"),
                rx.el.h1("Learn a new hobby"),
                rx.el.p("Set a target and a deadline. We fit the training into your free time.",
                        class_name="secondary", style={"margin-top": "6px"}),
            ),
            class_name="page-head",
        ),
        rx.el.div(form(), trace(), class_name="grid-2 stack-lg"),
    )
