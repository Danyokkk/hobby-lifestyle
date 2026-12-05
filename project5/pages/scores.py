"""Scores: your points and streak, how scoring works, and the leaderboard."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.layout import layout
from project5.components.ui import avatar, empty_state, field, link, metric, progress, section, select, t
from project5.models import LEVELS
from project5.rules import POINT_RULES
from project5.state import AppState, ScoresState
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


# Why points exist, in three short answers.
WHY = (
    ("Eye", "What they are",
     "Points count the practice you actually did: every finished session, every daily practice, every goal."),
    ("Gift", "What they give you",
     "Levels to climb, a place on the leaderboard with people at your level, and proof of how far you have come."),
    ("Heartbeat", "Why we have them",
     "Learning a hobby is slow. Points and the streak make small daily progress visible, so it is easier to keep "
     "going on days when you do not feel it."),
)


def how_points_work():
    def rule(r):
        return rx.el.div(
            rx.match(r.icon, *[(i, icon(i, 18)) for i, _, _ in POINT_RULES], icon("Star", 18)),
            rx.el.div(rx.el.p(r.label, style={"font-weight": "500"}), rx.el.p(r.text, class_name="small secondary"),
                      class_name="grow"),
            class_name="list-row",
        )

    return section(
        t("How points work"),
        rx.el.div(rx.foreach(ScoresState.point_rules, rule), class_name="list"),
        rx.el.div(
            *[rx.el.div(icon(i, 20), rx.el.p(t(title), style={"font-weight": "600"}),
                        rx.el.p(t(text), class_name="small secondary"), class_name="why stack", style={"gap": "6px"})
              for i, title, text in WHY],
            class_name="why-grid",
        ),
        rx.el.p(icon("ShieldCheck", 14), t("The admin sets these numbers for everyone."), " ",
                link("/admin", t("Admin"), style={"text-decoration": "underline"}),
                class_name="row tiny muted wrap", style={"gap": "6px"}),
    )


def level_card():
    return rx.el.div(
        rx.el.div(
            rx.el.span(icon("Star", 22, "fill"), class_name="role-icon"),
            rx.el.div(rx.el.p(t("Level"), " ", AppState.level, style={"font-weight": "600"}),
                      rx.el.p(AppState.points_to_next_level, " ", t("points to the next level"),
                              class_name="small secondary"),
                      class_name="grow"),
            class_name="row",
        ),
        progress(AppState.level_progress, "Level progress"),
        class_name="card stack",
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
                    rx.el.button(
                        metric(t("Daily streak"),
                               rx.el.span(icon("Fire", 22, "fill", class_name="fire lit"), ScoresState.streak,
                                          class_name="row", style={"gap": "6px"}),
                               ScoresState.streak_label),
                        type="button", class_name="metric-btn", on_click=AppState.open_streak,
                        custom_attrs={"aria-label": t("Daily streak: tap to see your streak calendar")},
                    ),
                    metric(t("Sessions done"), ScoresState.sessions_done_total, t("this goal")),
                    metric(t("Goals reached"), ScoresState.goals_completed),
                    class_name="metrics",
                ),
                level_card(),
                how_points_work(),
                class_name="stack-lg",
            ),
            rx.cond(ScoresState.rules.leaderboard, section(
                t("Leaderboard"),
                rx.el.div(
                    field(t("Hobby"), rx.el.div(
                        rx.el.select(rx.foreach(ScoresState.hobby_options, lambda o: rx.el.option(o[1], value=o[0])),
                                     value=ScoresState.hobby_filter, on_change=ScoresState.set_hobby_filter,
                                     id="lb-hobby", class_name="input"),
                        icon("CaretDown", 16), class_name="select-wrap"), html_for="lb-hobby"),
                    field(t("Level"), select([(lv, t(lv)) for lv in ("All levels", *LEVELS)], ScoresState.level_filter,
                                             ScoresState.set_level_filter, id="lb-level"), html_for="lb-level"),
                    style={"display": "grid", "grid-template-columns": "1fr 1fr", "gap": "12px"},
                ),
                rx.cond(
                    ScoresState.leaderboard.length() > 0,
                    rx.el.div(rx.foreach(ScoresState.leaderboard, lb_row), class_name="list"),
                    rx.el.div(empty_state("Trophy", t("No one here yet"),
                                          t("Try another hobby or level, or invite friends from Connect.")),
                              class_name="card"),
                ),
                rx.cond(
                    ~ScoresState.profile.show_on_leaderboard,
                    rx.el.p(icon("EyeSlash", 14), t("You are hidden from leaderboards."), " ",
                            link("/profile", t("Change in Profile"), style={"text-decoration": "underline"}),
                            class_name="row small secondary wrap", style={"gap": "6px"}),
                ),
            )),
            class_name="grid-2 stack-lg",
        ),
    )
