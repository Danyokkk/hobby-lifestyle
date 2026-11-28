"""Today: the home screen. What to do today, one tap to finish it, the goal."""

from __future__ import annotations

import reflex as rx

from project5.components.health import health_summary
from project5.components.icons import hobby_icon, icon
from project5.components.layout import layout
from project5.components.session import session_row
from project5.components.ui import link, progress, section, t
from project5.state import AppState, AssistantState, PlanState


def coach_card():
    """The assistant's line for today: what keeps the streak, a warning near
    midnight (the card freezes over in the browser), or a cheer once done."""
    c = AppState.coach
    return rx.el.button(
        rx.el.span(rx.match(
            c.icon,
            ("Fire", icon("Fire", 22, "fill")),
            ("Snowflake", icon("Snowflake", 22, "fill")),
            ("Trophy", icon("Trophy", 22, "fill")),
            ("CheckCircle", icon("CheckCircle", 22, "fill")),
            ("Lightning", icon("Lightning", 22, "fill")),
            icon("Sparkle", 22, "fill"),
        ), class_name="coach-icon"),
        rx.el.span(
            rx.el.span(c.title, class_name="coach-title"),
            rx.el.span(c.text, class_name="small secondary"),
            rx.cond(
                ~AppState.today_done,
                # The words and the time are one run of text: a narrow screen wraps it like a sentence.
                rx.el.span(icon("Timer", 14),
                           rx.el.span(t("Do one thing before midnight:"), " ",
                                      rx.el.span(class_name="countdown mono nowrap",
                                                 custom_attrs={"data-countdown": "long"})),
                           class_name="risk-only row tiny", style={"gap": "4px"}),
            ),
            class_name="stack grow", style={"gap": "2px", "text-align": "left"},
        ),
        icon("CaretRight", 18),
        class_name="coach coach-" + c.tone,
        type="button",
        on_click=AppState.open_streak,
    )


def assistant_button():
    return rx.el.button(
        rx.el.span(icon("Sparkle", 24, "fill"), class_name="voice-dot"),
        rx.el.span(
            rx.el.span(t("Ask your Hobby Assistant"), style={"font-weight": "600", "display": "block"}),
            rx.el.span(t("Tips, motivation, or change your plan by voice"), class_name="small secondary"),
        ),
        class_name="voice",
        type="button",
        on_click=AssistantState.toggle,
    )


def daily_practice():
    """The 10-minute practice: there is always something to do, even on rest days."""
    return rx.el.div(
        rx.el.button(
            rx.el.span(AppState.practice_minutes, " ", t("min"), " · ", t("Any day"), class_name="mono tiny secondary"),
            rx.el.span(t("Daily practice"), class_name="session-title"),
            rx.el.span(t("A few minutes of anything for your hobby. Keeps the streak on rest days."),
                       class_name="small secondary"),
            class_name="session-open",
            type="button",
            on_click=AppState.toggle_practice,
        ),
        rx.el.button(
            icon("Check", 18, "bold"), t("Done"),
            class_name=rx.cond(AppState.practice_done_today, "done-btn is-done", "done-btn"),
            type="button",
            on_click=AppState.toggle_practice,
            custom_attrs={"aria-pressed": AppState.practice_done_today},
        ),
        class_name=rx.cond(AppState.practice_done_today, "session done", "session"),
    )


def today_list():
    return section(
        t("To do today"),
        rx.el.div(rx.foreach(AppState.today_sessions, session_row), daily_practice(), class_name="list"),
    )


def goal_card():
    return link(
        "/plan",
        rx.el.div(
            rx.el.span(hobby_icon(AppState.goal.hobby, 20), class_name="role-icon"),
            rx.el.div(
                rx.el.p(t("Your goal"), class_name="eyebrow"),
                rx.el.h2(AppState.goal_target),
                class_name="grow",
            ),
            icon("CaretRight", 18),
            class_name="row",
        ),
        rx.el.div(
            rx.el.span(t("Week"), " ", AppState.current_week, " / ", AppState.plan_weeks, class_name="small"),
            rx.el.span(AppState.goal_progress, "%", class_name="mono small"),
            class_name="between",
        ),
        progress(AppState.goal_progress, "Goal progress"),
        rx.el.p(AppState.current_milestone, class_name="small secondary"),
        class_name="card stack goal-card",
    )


def next_up():
    return rx.cond(
        AppState.next_session.length() > 0,
        section(
            t("Next up"),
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
                rx.el.h1(t("Today")),
            ),
            class_name="page-head",
        ),
        rx.el.div(
            rx.el.div(coach_card(), health_summary(), today_list(), assistant_button(), class_name="stack-lg"),
            rx.el.div(goal_card(), next_up(), class_name="stack-lg sticky"),
            class_name="grid-2 stack-lg",
        ),
    )
