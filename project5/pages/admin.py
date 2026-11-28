"""Admin: the scoring and streak rules for everyone, behind ADMIN_PASSWORD."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.layout import layout
from project5.components.ui import button, empty_state, error_text, link, section, t
from project5.state import AdminState
from project5.state.admin import RuleField


def rule_input(f: RuleField):
    return rx.el.label(
        rx.el.span(f.label, class_name="small"),
        rx.el.input(type="number", name=f.name, default_value=f.value.to_string(), min=f.low, max=f.high,
                    step=1, class_name="input mono", required=True, key=f.name + f.value.to_string()),
        class_name="stack admin-field", style={"gap": "6px"},
    )


def locked():
    return rx.cond(
        AdminState.admin_configured,
        rx.el.form(
            rx.el.p(t("Enter the admin password to change the rules."), class_name="secondary"),
            rx.el.input(type="password", name="password", class_name="input", auto_complete="current-password",
                        placeholder=t("Admin password"), required=True,
                        custom_attrs={"aria-label": t("Admin password")}),
            error_text(AdminState.admin_error),
            button(t("Unlock"), variant="primary", type="submit"),
            on_submit=AdminState.unlock,
            reset_on_submit=True,
            class_name="card stack",
            style={"max-width": "420px"},
        ),
        rx.el.div(
            empty_state("LockKey", t("Admin is switched off"),
                        t("Set ADMIN_PASSWORD in the .env file and restart the app to turn it on.")),
            class_name="card",
        ),
    )


def editor():
    return rx.el.div(
        rx.el.form(
            rx.el.div(rx.foreach(AdminState.rule_fields, rule_input), class_name="admin-grid"),
            rx.el.label(
                rx.el.input(type="checkbox", name="leaderboard", default_checked=AdminState.rules.leaderboard,
                            key=AdminState.rules.leaderboard.to_string()),
                t("Show the leaderboard on Scores"),
                class_name="row small", style={"gap": "8px"},
            ),
            rx.el.div(
                button(t("Save rules"), variant="primary", type="submit", icon_name="FloppyDisk"),
                button(t("Back to defaults"), on_click=AdminState.reset_rules),
                button(t("Lock"), variant="ghost", icon_name="LockKey", on_click=AdminState.lock),
                class_name="row wrap", style={"gap": "8px"},
            ),
            on_submit=AdminState.save_rules,
            reset_on_submit=False,
            class_name="card stack-lg",
        ),
        rx.el.p(icon("Info", 14), t("Changes apply to everyone on their next page load. Points from the current plan "
                                    "and the daily practice are counted again with the new values."),
                class_name="row small secondary", style={"gap": "6px"}),
        class_name="stack",
    )


def admin_page() -> rx.Component:
    return layout(
        "admin",
        rx.el.header(
            rx.el.div(rx.el.p(t("Admin"), class_name="eyebrow"), rx.el.h1(t("Scoring rules"))),
            class_name="page-head",
        ),
        section(
            t("Points, levels and streaks"),
            rx.cond(AdminState.unlocked_view, editor(), locked()),
        ),
        link("/scores", icon("ArrowLeft", 16), t("How points work"), class_name="row small",
             style={"gap": "6px"}),
        open_during_setup=True,
    )
