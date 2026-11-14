"""Today: the home screen. The day's practice, the score, the goal."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import hobby_icon, icon
from project5.components.layout import layout
from project5.components.session import session_row
from project5.components.ui import empty_state, link, metric, progress, section
from project5.state import AppState, AssistantState, PlanState


def voice_button():
    return rx.el.button(
        rx.el.span(icon("Microphone", 26, "fill"), class_name="voice-dot"),
        rx.el.span(
            rx.el.span("Talk to your planner", style={"font-weight": "600", "display": "block"}),
            rx.el.span("Move, skip or reschedule by voice", class_name="small secondary"),
        ),
        class_name="voice",
        type="button",
        on_click=AssistantState.toggle,
    )


def goal_card():
    return rx.el.div(
        rx.el.div(
            rx.el.span(hobby_icon(AppState.goal.hobby, 20), class_name="role-icon"),
            rx.el.div(
                rx.el.p("Active goal", class_name="eyebrow"),
                rx.el.h2(AppState.goal.target),
                class_name="grow",
            ),
            rx.el.div(
                rx.el.span(AppState.points, class_name="big-number"),
                rx.el.span("points", class_name="tiny muted", style={"display": "block", "text-align": "right"}),
            ),
            class_name="row",
            style={"align-items": "flex-start"},
        ),
        rx.el.div(
            rx.el.div(
                rx.el.span("Week ", AppState.current_week, " of ", AppState.plan_weeks, class_name="small",
                           style={"font-weight": "500"}),
                rx.el.span(AppState.goal_progress, "%", class_name="mono small"),
                class_name="between",
            ),
            progress(AppState.goal_progress, "Goal progress"),
            rx.el.p(AppState.current_milestone, " · due ", AppState.deadline_label, class_name="small secondary"),
            class_name="stack",
            style={"gap": "8px"},
        ),
        class_name="card stack",
        style={"gap": "16px"},
    )


def today_sessions():
    return section(
        "Today's practice",
        rx.cond(
            AppState.today_sessions.length() > 0,
            rx.el.div(rx.foreach(AppState.today_sessions, session_row), class_name="list"),
            rx.el.div(
                empty_state(
                    "Coffee",
                    "Rest day",
                    "No practice planned today. Recovery is part of the plan.",
                    link("/plan", icon("CalendarDots", 18), "Open this week", class_name="btn"),
                ),
                class_name="card",
            ),
        ),
        action=rx.el.span(AppState.today_sessions.length(), " planned", class_name="small muted"),
    )


def metrics_block():
    return section(
        "This week",
        rx.el.div(
            metric("Sessions done", rx.el.span(AppState.week_done, "/", AppState.week_total)),
            metric("Current streak", rx.el.span(AppState.streak), "sessions in a row"),
            metric("Goal progress", rx.el.span(AppState.goal_progress, "%")),
            metric(
                "Leaderboard rank",
                rx.cond(AppState.my_rank > 0, rx.el.span("#", AppState.my_rank), rx.el.span("Hidden")),
                AppState.goal.hobby + " · " + AppState.goal.level,
            ),
            class_name="metrics",
        ),
    )


def next_up():
    return rx.cond(
        AppState.next_session.length() > 0,
        section(
            "Next up",
            rx.foreach(
                AppState.next_session,
                lambda s: rx.el.button(
                    rx.el.div(
                        rx.el.p(s.day, " · ", s.start, "-", s.end, class_name="mono small secondary"),
                        rx.el.p(s.title, style={"font-weight": "600"}),
                        class_name="grow",
                        style={"text-align": "left"},
                    ),
                    icon("CaretRight", 18),
                    class_name="card row",
                    type="button",
                    style={"width": "100%", "cursor": "pointer"},
                    on_click=PlanState.open_session(s.id),
                ),
            ),
        ),
    )


def today_page() -> rx.Component:
    return layout(
        "today",
        rx.el.header(
            rx.el.div(
                rx.el.p(AppState.today_label, class_name="eyebrow"),
                rx.el.h1("Today"),
            ),
            link("/profile", rx.el.span(AppState.initials, class_name="avatar me"),
                 custom_attrs={"aria-label": "Profile"}),
            class_name="page-head",
        ),
        rx.el.div(
            rx.el.div(voice_button(), goal_card(), today_sessions(), class_name="stack-lg"),
            rx.el.div(metrics_block(), next_up(), class_name="stack-lg sticky"),
            class_name="grid-2 stack-lg",
        ),
    )
