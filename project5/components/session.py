"""Session pieces shared by Today and Plan: the row, the status label, and
the action sheet for done / skip / move / reschedule."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.ui import button, sheet, tag
from project5.state import AppState, PlanState
from project5.state.app import SessionView


def status_tag(status) -> rx.Component:
    """Neutral label + icon: the accent is kept for the checkmark itself."""
    return rx.match(
        status,
        ("done", tag(icon("Check", 12, "bold"), "Done")),
        ("skipped", tag(icon("SkipForward", 12), "Skipped")),
        tag(icon("Clock", 12), "Planned"),
    )


def check_button(session: SessionView) -> rx.Component:
    return rx.el.button(
        rx.cond(
            session.status == "skipped",
            icon("SkipForward", 14),
            icon("Check", 16, "bold"),
        ),
        class_name=rx.cond(session.status == "skipped", "check skipped", "check"),
        role="checkbox",
        type="button",
        on_click=AppState.toggle_done(session.id),
        custom_attrs={
            "aria-checked": session.status == "done",
            "aria-label": "Done: " + session.title,
        },
    )


def session_row(session: SessionView) -> rx.Component:
    return rx.el.div(
        rx.el.span(session.start, class_name="session-time"),
        rx.el.button(
            rx.el.span(session.title, class_name="session-title"),
            rx.el.span(session.detail, class_name="small secondary"),
            rx.el.span(
                status_tag(session.status),
                rx.el.span(session.minutes, " min", class_name="tiny muted mono", style={"white-space": "nowrap"}),
                rx.cond(session.reminder, icon("Bell", 14, custom_attrs={"aria-label": "Reminder on"})),
                class_name="row",
                style={"gap": "8px", "margin-top": "4px"},
            ),
            class_name="session-open",
            type="button",
            on_click=PlanState.open_session(session.id),
            custom_attrs={"aria-label": "Open " + session.title},
        ),
        check_button(session),
        class_name=rx.cond(session.status == "done", "session done", "session"),
    )


def session_sheet() -> rx.Component:
    """Opens when a session is tapped, on Today or in the timetable."""

    def body(s: SessionView):
        return rx.el.div(
            rx.el.div(
                rx.el.p(s.day, ", ", s.start, "-", s.end, class_name="mono secondary"),
                rx.el.h3(s.title),
                rx.el.p(s.detail, class_name="secondary"),
                rx.el.p(icon("BookOpenText", 16), s.resource, class_name="row small secondary",
                        style={"gap": "8px"}),
                rx.el.div(status_tag(s.status), tag("+", s.points, " pts", extra="mono"),
                          class_name="row", style={"gap": "8px"}),
                class_name="stack",
                style={"gap": "8px"},
            ),
            rx.el.div(
                rx.cond(
                    s.status == "done",
                    button("Mark not done", icon_name="ArrowCounterClockwise", on_click=PlanState.sheet_done),
                    button("Mark done", icon_name="Check", variant="primary", on_click=PlanState.sheet_done),
                ),
                rx.cond(
                    s.status == "skipped",
                    button("Restore", icon_name="ArrowCounterClockwise",
                           on_click=[AppState.restore_session(s.id), PlanState.close_session]),
                    button("Skip", icon_name="SkipForward", on_click=PlanState.sheet_skip),
                ),
                button("Next free slot", icon_name="ArrowsClockwise", on_click=PlanState.reschedule_next),
                class_name="row wrap",
                style={"gap": "8px"},
            ),
            rx.el.hr(class_name="divider"),
            rx.el.div(
                rx.el.label("Move to", class_name="label", html_for="move-to"),
                rx.cond(
                    PlanState.move_options.length() > 0,
                    rx.el.div(
                        rx.el.div(
                            rx.el.select(
                                rx.el.option("Choose a free slot", value="", disabled=True),
                                rx.foreach(
                                    PlanState.move_options,
                                    lambda o: rx.el.option(o.label, value=o.value),
                                ),
                                id="move-to",
                                value=PlanState.move_choice,
                                on_change=PlanState.set_move_choice,
                                class_name="input",
                            ),
                            icon("CaretDown", 16),
                            class_name="select-wrap grow",
                        ),
                        button("Move", variant="primary", on_click=PlanState.confirm_move),
                        class_name="row",
                    ),
                    rx.el.p("No free slots in the next two weeks. Add one in Profile.",
                            class_name="small secondary"),
                ),
                class_name="field",
            ),
            rx.el.p("Only your free time slots are offered.", class_name="tiny muted"),
            class_name="stack-lg",
        )

    return sheet(
        PlanState.open_session_id != "",
        PlanState.close_session,
        "Session",
        rx.foreach(PlanState.open_session_view, body),
        label="Session details",
    )

