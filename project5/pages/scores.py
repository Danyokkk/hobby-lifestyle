"""Scores: your points and streak, how scoring works, and the leaderboard."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.layout import layout
from project5.components.ui import avatar, empty_state, field, link, metric, section, select, t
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
            rx.el.p(icon("Fire", 12), r.streak, class_name="row tiny muted mono",
                    style={"gap": "3px", "justify-content": "flex-end"}),
            style={"text-align": "right"},
        ),
        class_name=rx.cond(r.is_me, "list-row lb-me", "list-row"),
    )


POINT_RULES = (
    ("CheckCircle", "Completed session", "10 points, plus 1 for every 5 minutes"),
    ("Clock", "Daily practice", "5 points for 10 minutes on any day"),
    ("Target", "Goal reached", "150 points"),
    ("Fire", "Daily streak", "Days in a row with at least one thing done. A day with nothing done starts it again."),
)


def how_points_work():
    rows = POINT_RULES
    return section(
        t("How points work"),
        rx.el.div(
            *[
                rx.el.div(icon(i, 18),
                          rx.el.div(rx.el.p(t(label), style={"font-weight": "500"}),
                                    rx.el.p(t(value), class_name="small secondary"), class_name="grow"),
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
            rx.el.div(rx.el.p(t("Hobby tracker"), class_name="eyebrow"), rx.el.h1(t("Scores"))),
            class_name="page-head",
        ),
        rx.el.div(
            rx.el.div(
                rx.el.div(
                    metric(t("Total points"), ScoresState.points),
                    metric(t("Daily streak"), rx.el.span(icon("Fire", 22, "fill", class_name="fire lit"),
                                                          ScoresState.streak, class_name="row", style={"gap": "6px"}),
                           ScoresState.streak_label),
                    metric(t("Sessions done"), ScoresState.sessions_done_total, t("this goal")),
                    metric(t("Goals reached"), ScoresState.goals_completed),
                    class_name="metrics",
                ),
                how_points_work(),
                class_name="stack-lg",
            ),
            section(
                t("Leaderboard"),
                rx.el.div(
                    field(t("Hobby"), select([(h, t(h)) for h in ("All hobbies", *HOBBIES)], ScoresState.hobby_filter,
                                             ScoresState.set_hobby_filter, id="lb-hobby"), html_for="lb-hobby"),
                    field(t("Level"), select([(lv, t(lv)) for lv in ("All levels", *LEVELS)], ScoresState.level_filter,
                                             ScoresState.set_level_filter, id="lb-level"), html_for="lb-level"),
                    style={"display": "grid", "grid-template-columns": "1fr 1fr", "gap": "12px"},
                ),
                rx.cond(
                    ScoresState.leaderboard.length() > 0,
                    rx.el.div(rx.foreach(ScoresState.leaderboard, lb_row), class_name="list"),
                    rx.el.div(empty_state("Trophy", t("No one here yet"), t("Try another hobby or level.")),
                              class_name="card"),
                ),
                rx.cond(
                    ~ScoresState.profile.show_on_leaderboard,
                    rx.el.p(icon("EyeSlash", 14), t("You are hidden from leaderboards."), " ",
                            link("/profile", t("Change in Profile"), style={"text-decoration": "underline"}),
                            class_name="row small secondary wrap", style={"gap": "6px"}),
                ),
            ),
            class_name="grid-2 stack-lg",
        ),
    )
