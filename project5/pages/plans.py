"""Plans: the two monthly subscriptions and what each includes."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.layout import layout
from project5.components.ui import button, t, tag
from project5.state import AppState

PLANS = [
    {
        "name": "Basic",
        "price": "5",
        "pitch": "One hobby, planned around your week.",
        "features": [
            "One active goal with a generated training plan",
            "Week and month timetable views",
            "Move, skip and reschedule sessions",
            "Session reminders",
            "Points, streaks and the leaderboard for your hobby",
            "Connect: friends, invites and a shared practice week",
        ],
    },
    {
        "name": "Everything",
        "price": "15",
        "pitch": "Every hobby, every helper, no limits.",
        "features": [
            "Everything in Basic",
            "Unlimited goals, several hobbies at once",
            "Hobby Assistant with voice",
            "Researcher picks fresh guides each week",
            "Connector matches you with practice partners",
            "Two-way Google Calendar sync",
        ],
    },
]


def plan_card(plan: dict) -> rx.Component:
    current = AppState.subscription == plan["name"]
    return rx.el.article(
        rx.el.div(
            rx.el.h2(t(plan["name"])),
            rx.cond(current, tag(icon("Check", 12, "bold"), t("Current plan"))),
            class_name="between",
        ),
        rx.el.p(
            rx.el.span(plan["price"], class_name="price"),
            rx.el.span(" EUR", class_name="mono", style={"font-size": "18px"}),
            rx.el.span(" / ", t("month"), class_name="secondary"),
        ),
        rx.el.p(t(plan["pitch"]), class_name="secondary"),
        rx.el.ul(
            *[rx.el.li(icon("Check", 16, "bold"), t(f), class_name="feature") for f in plan["features"]],
            class_name="stack",
            style={"list-style": "none", "padding": "0", "margin": "0", "gap": "10px"},
        ),
        rx.cond(
            current,
            rx.el.p(icon("Check", 16, "bold"), t("You are on this plan"), class_name="row small secondary",
                    style={"gap": "8px", "justify-content": "center", "height": "44px"}),
            button(t(f"Choose {plan['name']}"), variant="primary", size="block",
                   on_click=AppState.choose_subscription(plan["name"])),
        ),
        class_name=rx.cond(current, "card stack-lg plan-current", "card stack-lg"),
    )


def plans_page() -> rx.Component:
    return layout(
        "plans",
        rx.el.header(
            rx.el.div(
                rx.el.p(t("Subscription"), class_name="eyebrow"),
                rx.el.h1(t("Plans")),
                rx.el.p(t("Monthly, cancel any time."), class_name="secondary", style={"margin-top": "6px"}),
            ),
            class_name="page-head",
        ),
        rx.el.div(*[plan_card(p) for p in PLANS], class_name="plans"),
        open_during_setup=True,
    )
