"""Session pieces shared by Today and Plan: the row with its Done button,
the status label, and the sheet for done / skip / move / Google Calendar."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.ui import button, sheet, t, tag
from project5.state import AppState, PlanState
from project5.state.app import SessionView


def status_tag(status) -> rx.Component:
    """Neutral label + icon: the accent is kept for the Done button itself."""
    return rx.match(
        status,
        ("done", tag(icon("Check", 12, "bold"), t("Done"))),
        ("skipped", tag(icon("SkipForward", 12), t("Skipped"))),
        tag(icon("Clock", 12), t("Planned")),
    )


def done_button(session: SessionView) -> rx.Component:
    """One big, obvious button. Tapping it again undoes it."""
    return rx.cond(
        session.status == "skipped",
        rx.el.button(icon("ArrowCounterClockwise", 16), t("Restore"), class_name="done-btn ghost", type="button",
                     on_click=AppState.restore_session(session.id)),
        rx.el.button(
            icon("Check", 18, "bold"),
            t("Done"),
            class_name=rx.cond(session.status == "done", "done-btn is-done", "done-btn"),
            type="button",
            on_click=AppState.toggle_done(session.id),
            custom_attrs={"aria-pressed": session.status == "done"},
        ),
    )


def session_row(session: SessionView) -> rx.Component:
    return rx.el.div(
        rx.el.button(
            rx.el.span(session.start, " · ", session.minutes, " ", t("min"), class_name="mono tiny secondary"),
            rx.el.span(session.title, class_name="session-title"),
            rx.el.span(session.detail, class_name="small secondary"),
            class_name="session-open",
            type="button",
            on_click=PlanState.open_session(session.id),
        ),
        done_button(session),
        class_name=rx.cond(session.status == "done", "session done", "session"),
    )


def session_sheet() -> rx.Component:
    """Opens when a session is tapped, on Today or in the timetable."""

    def move_section():
        return rx.fragment(
            rx.el.hr(class_name="divider"),
            rx.el.div(
                rx.el.label(t("Move to"), class_name="label", html_for="move-to"),
                rx.cond(
                    PlanState.move_options.length() > 0,
                    rx.el.div(
                        rx.el.div(
                            rx.el.select(
                                rx.el.option(t("Choose a free slot"), value="", disabled=True),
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
                        button(t("Move"), variant="primary", on_click=PlanState.confirm_move),
                        class_name="row",
                    ),
                    rx.el.p(t("No free slots in the next two weeks. Add one in Profile."),
                            class_name="small secondary"),
                ),
                class_name="field",
            ),
            rx.el.p(t("Only your free time slots are offered."), class_name="tiny muted"),
        )

    def body(s: SessionView):
        return rx.el.div(
            rx.el.div(
                rx.el.p(s.day, ", ", s.start, "-", s.end, class_name="mono secondary"),
                rx.el.h3(s.title),
                rx.el.p(s.detail, class_name="secondary"),
                rx.el.p(icon("BookOpenText", 16), s.resource, class_name="row small secondary",
                        style={"gap": "8px"}),
                rx.el.div(status_tag(s.status), tag("+", s.points, " ", t("pts"), extra="mono"),
                          class_name="row", style={"gap": "8px"}),
                class_name="stack",
                style={"gap": "8px"},
            ),
            rx.el.div(
                rx.cond(
                    s.status == "done",
                    button(t("Undo"), icon_name="ArrowCounterClockwise", on_click=PlanState.sheet_done),
                    button(t("Done"), icon_name="Check", variant="primary", on_click=PlanState.sheet_done),
                ),
                # A finished session stays where it happened: no skipping or moving it.
                rx.cond(
                    s.status == "skipped",
                    button(t("Restore"), icon_name="ArrowCounterClockwise",
                           on_click=[AppState.restore_session(s.id), PlanState.close_session]),
                    rx.cond(s.status != "done",
                            button(t("Skip"), icon_name="SkipForward", on_click=PlanState.sheet_skip)),
                ),
                rx.cond(s.status != "done",
                        button(t("Next free slot"), icon_name="ArrowsClockwise", on_click=PlanState.reschedule_next)),
                rx.cond(s.status != "done",
                        button(t("Delete"), icon_name="Trash", variant="danger", on_click=PlanState.sheet_delete)),
                rx.el.a(
                    icon("GoogleLogo", 18), t("Google Calendar"),
                    href=s.calendar_url, target="_blank", rel="noopener noreferrer", class_name="btn",
                    custom_attrs={"aria-label": t("Add to Google Calendar")},
                ),
                class_name="actions-grid",  # equal buttons, two to a row
            ),
            rx.cond(s.status != "done", move_section()),
            class_name="stack-lg",
        )

    return sheet(
        PlanState.open_session_id != "",
        PlanState.close_session,
        t("Session"),
        rx.foreach(PlanState.open_session_view, body),
        label="Session",
    )
