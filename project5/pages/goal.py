"""New goal: pick a hobby, a target, a level and a deadline; then watch the
Researcher, Planner, Checker and Connector build the plan, step by step."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import HOBBY_ICONS, icon
from project5.components.layout import layout
from project5.components.ui import button, chip, error_text, field, link, section, segmented, t
from project5.models import HOBBIES, LEVELS
from project5.state import AppState, GoalState

ROLE_ICONS = {"Researcher": "MagnifyingGlass", "Planner": "CalendarPlus", "Checker": "ShieldCheck",
              "Connector": "UsersThree"}


def hobby_picker():
    return rx.el.div(
        *[
            rx.el.button(
                icon(HOBBY_ICONS[h], 18), t(h),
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
        field(t("Hobby"), hobby_picker()),
        field(
            t("Target"),
            rx.el.div(
                # Typed text stays in the browser (default_value, not value): the server learns it as you type
                # but never writes it back, which is what made typing here feel slow and jumpy.
                rx.el.input(
                    id="target",
                    key=GoalState.form_key,
                    default_value=GoalState.target,
                    on_change=GoalState.set_target,
                    placeholder=GoalState.target_placeholder,
                    max_length=80,
                    class_name="input",
                    custom_attrs={"aria-invalid": GoalState.error != ""},
                ),
                chip(t("Use example"), False, on_click=GoalState.use_example),
                class_name="stack",
                style={"gap": "8px", "align-items": "flex-start"},
            ),
            html_for="target",
            hint=t("Something you can check, like a number of songs or a distance."),
        ),
        field(t("Current level"), segmented([(lvl, t(lvl)) for lvl in LEVELS], GoalState.level,
                                            GoalState.set_level, "Current level")),
        field(
            t("Deadline"),
            rx.el.input(
                id="deadline",
                type="date",
                key=GoalState.form_key,
                default_value=GoalState.deadline,
                min=GoalState.min_deadline,
                max=GoalState.max_deadline,
                on_change=GoalState.set_deadline,
                class_name="input",
            ),
            html_for="deadline",
            hint=t("Between 1 and 16 weeks from today."),
        ),
        error_text(GoalState.error),
        button(
            rx.cond(GoalState.building, t("Building your plan..."), t("Build my plan")),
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
            rx.el.div(rx.el.h3(AppState.texts[s.role]), rx.el.p(s.summary, class_name="small secondary"),
                      class_name="grow"),
            rx.cond(s.ok, icon("CheckCircle", 20, "fill"),
                    icon("WarningCircle", 20, "fill", style={"color": "var(--accent)"})),
            class_name="role appear",
        )

    def working():
        """The live line: what the helpers are doing right now."""
        return rx.el.div(
            rx.el.span(icon("CircleNotch", 20, class_name="spin"), class_name="role-icon"),
            rx.el.div(
                rx.el.p(GoalState.working, class_name="small", style={"font-weight": "500"}),
                rx.el.div(class_name="skel", style={"width": "70%", "height": "12px", "margin-top": "8px"}),
                class_name="grow",
            ),
            class_name="role",
            role="status",
        )

    return rx.cond(
        GoalState.building | GoalState.finished,
        section(
            t("Your helpers"),
            rx.el.div(
                rx.foreach(GoalState.steps, step),
                rx.cond(GoalState.building, working()),
                class_name="list",
                custom_attrs={"aria-live": "polite"},
            ),
            rx.cond(
                GoalState.finished,
                rx.el.div(
                    rx.el.p(icon("CheckCircle", 18, "fill"), t("Plan ready:"), " ", GoalState.goal_target,
                            class_name="row", style={"gap": "8px", "font-weight": "500"}),
                    rx.cond(GoalState.run_info != "", rx.el.p(GoalState.run_info, class_name="tiny muted mono")),
                    link("/plan", t("See the timetable"), icon("ArrowRight", 18), class_name="btn btn-primary"),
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
                rx.el.p(t("Skill goal planner"), class_name="eyebrow"),
                rx.el.h1(t("Learn a new hobby")),
                rx.el.p(t("Set a target and a deadline. We fit the training into your free time."),
                        class_name="secondary", style={"margin-top": "6px"}),
            ),
            class_name="page-head",
        ),
        rx.el.div(form(), trace(), class_name="grid-2 stack-lg"),
        setup=1,
    )
