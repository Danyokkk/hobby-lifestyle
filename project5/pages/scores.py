"""Scores: your points and streak, how scoring works, and the leaderboard."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.layout import layout
from project5.components.ui import avatar, empty_state, field, link, metric, section, select
from project5.models import HOBBIES, LEVELS
from project5.state import ScoresState
from project5.state.scores import Row


def lb_row(r: Row):
    return rx.el.div(
        rx.el.span(r.rank, class_name="rank"),
        avatar(r.initials, r.is_me),
        rx.el.div(
            rx.el.p(r.name, style={"font-weight": rx.cond(r.is_me, "600", "500")}),
            rx.el.p(r.detail, class_name="tiny muted"),
            class_name="grow",
        ),
        rx.el.div(
            rx.el.p(r.points, class_name="mono", style={"font-weight": "500"}),
            rx.el.p(icon("Flame", 12), r.streak, class_name="row tiny muted mono",
                    style={"gap": "3px", "justify-content": "flex-end"}),
            style={"text-align": "right"},
        ),
        class_name=rx.cond(r.is_me, "list-row lb-me", "list-row"),
    )


def how_points_work():
    rows = [
        ("CheckCircle", "Completed session", "10 points, plus 1 for every 5 minutes"),
        ("Target", "Goal reached", "150 points"),
        ("Flame", "Streak", "Sessions done in a row. A skip starts it again."),
    ]
    return section(
        "How points work",
        rx.el.div(
            *[
                rx.el.div(icon(i, 18),
                          rx.el.div(rx.el.p(label, style={"font-weight": "500"}),
                                    rx.el.p(value, class_name="small secondary"), class_name="grow"),
                          class_name="list-row")
                for i, label, value in rows
            ],
            class_name="list",
        ),
    )


def scores_page() -> rx.Component:
    return layout(
        "scores",
        rx.el.header(
            rx.el.div(rx.el.p("Hobby tracker", class_name="eyebrow"), rx.el.h1("Scores")),
            class_name="page-head",
        ),
        rx.el.div(
            rx.el.div(
                rx.el.div(
                    metric("Total points", ScoresState.points),
                    metric("Current streak", ScoresState.streak, "sessions in a row"),
                    metric("Sessions done", ScoresState.sessions_done_total, "this goal"),
                    metric("Goals reached", ScoresState.goals_completed),
                    class_name="metrics",
                ),
                how_points_work(),
                class_name="stack-lg",
            ),
            section(
                "Leaderboard",
                rx.el.div(
                    field("Hobby", select(["All hobbies", *HOBBIES], ScoresState.hobby_filter,
                                          ScoresState.set_hobby_filter, id="lb-hobby"), html_for="lb-hobby"),
                    field("Level", select(["All levels", *LEVELS], ScoresState.level_filter,
                                          ScoresState.set_level_filter, id="lb-level"), html_for="lb-level"),
                    style={"display": "grid", "grid-template-columns": "1fr 1fr", "gap": "12px"},
                ),
                rx.cond(
                    ScoresState.leaderboard.length() > 0,
                    rx.el.div(rx.foreach(ScoresState.leaderboard, lb_row), class_name="list"),
                    rx.el.div(empty_state("Trophy", "No one here yet", "Try another hobby or level."),
                              class_name="card"),
                ),
                rx.cond(
                    ~ScoresState.profile.show_on_leaderboard,
                    rx.el.p(icon("EyeSlash", 14), "You are hidden from leaderboards. ",
                            link("/profile", "Change in Profile", style={"text-decoration": "underline"}),
                            class_name="row small secondary wrap", style={"gap": "6px"}),
                ),
            ),
            class_name="grid-2 stack-lg",
        ),
    )
