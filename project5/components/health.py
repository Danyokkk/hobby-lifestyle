"""The plan health card (Plan page) and its one-line summary (Today page)."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.ui import button, link, section, t
from project5.state import AppState


def issue_row(issue):
    return rx.el.div(
        rx.el.span(
            rx.cond(issue.severity == "high", icon("WarningCircle", 20, "fill"), icon("Info", 20)),
            class_name="health-icon health-" + issue.severity,
        ),
        rx.el.p(issue.text, class_name="small grow"),
        button(issue.fix, size="sm", on_click=AppState.fix_health(issue.kind)),
        class_name="list-row health-row",
    )


def health_card():
    """Every problem with its one-tap fix, or a short all-clear."""
    many = AppState.health.length() > 1
    return section(
        t("Plan health"),
        rx.cond(
            AppState.health.length() > 0,
            rx.el.div(rx.foreach(AppState.health, issue_row), class_name="list"),
            rx.el.p(icon("CheckCircle", 18, "fill"),
                    t("All good: every session fits your free time and nothing is overdue."),
                    class_name="row small secondary health-ok"),
        ),
        action=rx.cond(many, button(t("Fix all"), variant="primary", size="sm", on_click=AppState.fix_all_health)),
        id="health",
    )


def health_summary():
    """On Today: one line when something needs attention, nothing otherwise."""
    return rx.cond(
        AppState.health.length() > 0,
        link(
            "/plan",
            rx.el.span(icon("Stethoscope", 20), class_name="health-icon health-high"),
            rx.el.span(
                rx.el.span(t("Plan health"), style={"font-weight": "600"}),
                rx.el.span(AppState.health[0].text, class_name="small secondary"),
                class_name="stack grow",
                style={"gap": "2px"},
            ),
            icon("CaretRight", 18),
            class_name="card row health-summary",
        ),
    )
