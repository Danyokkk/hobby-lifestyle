"""Plan: weekly practice schedule (week / month timetable), reminders,
milestones, Google Calendar, and what each helper contributed."""

from __future__ import annotations

import reflex as rx

from project5.components.calendar_card import calendar_section
from project5.components.health import health_card
from project5.components.icons import icon
from project5.components.layout import layout
from project5.components.ui import button, empty_state, icon_button, link, section, segmented, switch, t, tag
from project5.i18n import DAYS_SHORT
from project5.state import AppState, PlanState
from project5.state.plan import DayView, MonthCell, ReminderView

# ---------- week ----------

def slot_button(s):
    return rx.el.button(
        rx.el.span(s.start, class_name="mono tiny secondary"),
        rx.el.span(s.title, class_name="slot-title small", style={"font-weight": "500"}),
        rx.cond(s.status == "done", rx.el.span(icon("CheckCircle", 16, "fill"), class_name="slot-done")),
        class_name=rx.cond(s.status == "skipped", "slot skipped", "slot"),
        type="button",
        on_click=PlanState.open_session(s.id),
        custom_attrs={"aria-label": s.title + ", " + s.start},
    )


def day_column(day: DayView):
    return rx.el.div(
        rx.el.div(
            rx.el.span(day.name, class_name="tiny muted"),
            rx.el.span(day.number, class_name="day-num"),
            class_name="day-date",
        ),
        rx.el.div(
            rx.cond(
                day.sessions.length() > 0,
                rx.foreach(day.sessions, slot_button),
                rx.el.span(t("Rest"), class_name="small muted", style={"padding": "10px 0"}),
            ),
            class_name="stack",
            style={"gap": "6px"},
        ),
        class_name=rx.cond(day.is_today, "day today", "day"),
    )


def week_view():
    return rx.el.div(
        rx.el.div(
            icon_button("CaretLeft", t("Previous week"), on_click=PlanState.shift_week(-1)),
            rx.el.div(
                rx.el.p(PlanState.week_title, class_name="small", style={"font-weight": "600"}),
                rx.el.p(PlanState.week_milestone, class_name="small secondary"),
                class_name="grow",
                style={"text-align": "center"},
            ),
            icon_button("CaretRight", t("Next week"), on_click=PlanState.shift_week(1)),
            class_name="row",
        ),
        rx.el.div(rx.foreach(PlanState.week_days, day_column), class_name="week"),
        rx.el.div(
            rx.el.button(t("This week"), class_name="chip", type="button", on_click=PlanState.this_week),
            rx.el.span(t("Tap a session to move or skip it."), class_name="small muted"),
            class_name="row wrap",
        ),
        class_name="stack",
    )


# ---------- month ----------

def month_cell(cell: MonthCell):
    classes = rx.cond(cell.is_today, "cell today",
                      rx.cond(cell.in_month, rx.cond(cell.planned > 0, "cell has", "cell"), "cell out"))
    return rx.el.button(
        rx.el.span(cell.number),
        rx.el.span(
            rx.foreach(rx.Var.range(cell.done), lambda _: rx.el.span(class_name="dot filled")),
            rx.foreach(rx.Var.range(cell.planned - cell.done), lambda _: rx.el.span(class_name="dot")),
            class_name="dots",
        ),
        class_name=classes,
        type="button",
        on_click=PlanState.open_week_of(cell.iso),
        custom_attrs={"aria-label": cell.iso},
    )


def month_view():
    return rx.el.div(
        rx.el.div(
            icon_button("CaretLeft", t("Previous month"), on_click=PlanState.shift_month(-1)),
            rx.el.p(PlanState.month_title, class_name="grow", style={"text-align": "center", "font-weight": "600"}),
            icon_button("CaretRight", t("Next month"), on_click=PlanState.shift_month(1)),
            class_name="row",
        ),
        rx.el.div(
            rx.cond(
                AppState.lang == "ru",
                rx.fragment(*[rx.el.span(d, class_name="month-head") for d in DAYS_SHORT["ru"]]),
                rx.fragment(*[rx.el.span(d, class_name="month-head") for d in DAYS_SHORT["en"]]),
            ),
            rx.foreach(PlanState.month_cells, month_cell),
            class_name="month card",
        ),
        rx.el.p(PlanState.month_note, class_name="small", style={"font-weight": "500"}),
        rx.el.div(
            rx.el.span(rx.el.span(class_name="dot filled"), t("Done"), class_name="row tiny secondary",
                       style={"gap": "6px"}),
            rx.el.span(rx.el.span(class_name="dot"), t("Planned"), class_name="row tiny secondary",
                       style={"gap": "6px"}),
            rx.el.span(t("Tap a day to open its week."), class_name="tiny muted"),
            class_name="row wrap",
            style={"gap": "16px"},
        ),
        class_name="stack",
    )


# ---------- reminders ----------

def reminder_row(r: ReminderView):
    return rx.el.div(
        rx.cond(r.enabled, icon("Bell", 20), icon("BellSlash", 20, style={"color": "var(--muted)"})),
        rx.el.div(
            rx.el.p(r.title, style={"font-weight": "500"}),
            rx.el.p(t("Notify"), " ", rx.el.span(r.when, class_name="mono"), class_name="small secondary"),
            rx.el.p(r.session_time, class_name="tiny muted mono"),
            class_name="grow",
        ),
        switch(r.enabled, lambda value: PlanState.set_reminder(r.session_id, value), r.title),
        class_name="list-row",
    )


def reminders_view():
    return rx.el.div(
        rx.el.p(t("Each reminder arrives 15 minutes before the session. Next 7 days:"),
                class_name="small secondary"),
        rx.cond(
            PlanState.reminders.length() > 0,
            rx.el.div(rx.foreach(PlanState.reminders, reminder_row), class_name="list"),
            rx.el.div(empty_state("BellSlash", t("No upcoming sessions"),
                                  t("Reminders appear here for the next 7 days.")), class_name="card"),
        ),
        class_name="stack",
    )


# ---------- milestones and helpers ----------

def milestones():
    def row(m):
        return rx.el.div(
            rx.el.span(t("W"), m.week, class_name="mono small muted", style={"width": "36px"}),
            rx.el.div(
                rx.el.p(m.title, style={"font-weight": "500"}),
                rx.el.p(m.detail, class_name="small secondary"),
                class_name="grow",
            ),
            rx.cond(
                m.week < PlanState.current_week,
                tag(icon("Check", 12, "bold"), t("Past")),
                rx.cond(m.week == PlanState.current_week, tag(icon("ArrowRight", 12), t("This week")),
                        rx.fragment()),
            ),
            class_name="list-row",
        )

    return section(t("Weekly milestones"), rx.el.div(rx.foreach(PlanState.milestone_views, row), class_name="list"))


ROLES = (
    ("MagnifyingGlass", "Researcher", "Guides and resources"),
    ("CalendarPlus", "Planner", "Sessions in your timetable"),
    ("UsersThree", "Connector", "People at your level"),
)


def resource_row(r):
    """A web result opens in a new tab; a built-in one is plain text."""
    title = rx.cond(
        r.url != "",
        rx.el.a(r.title, icon("ArrowSquareOut", 12), href=r.url, target="_blank", rel="noopener noreferrer",
                class_name="resource-link"),
        rx.el.span(r.title),
    )
    return rx.el.div(
        rx.el.p(rx.el.span(r.kind, class_name="tag"), " ", r.source, ": ", title, class_name="small secondary"),
        rx.cond(r.note != "", rx.el.p(r.note, class_name="tiny muted")),
        class_name="stack",
        style={"gap": "2px"},
    )


def helpers():
    def role(icon_name: str, name: str, what: str, *body):
        return rx.el.div(
            rx.el.span(icon(icon_name, 20), class_name="role-icon"),
            rx.el.div(
                rx.el.div(rx.el.h3(t(name)), rx.el.p(t(what), class_name="tiny muted"), class_name="stack",
                          style={"gap": "2px"}),
                *body,
                class_name="grow stack",
                style={"gap": "6px"},
            ),
            class_name="role",
        )

    return section(
        t("How this plan was built"),
        rx.el.div(
            role(
                "MagnifyingGlass", "Researcher", "Guides and resources",
                rx.foreach(PlanState.resource_views, resource_row),
            ),
            role(
                "CalendarPlus", "Planner", "Sessions in your timetable",
                rx.el.p(t("Sessions"), ": ", PlanState.sessions.length(), " · ", t("Weeks"), ": ",
                        PlanState.plan_weeks, ". ", t("Only in your free time."), class_name="small secondary"),
                link("/profile", t("Edit free time"), class_name="btn btn-sm", style={"align-self": "flex-start"}),
            ),
            role(
                "UsersThree", "Connector", "People at your level",
                rx.cond(
                    PlanState.suggested_people.length() > 0,
                    rx.foreach(
                        PlanState.suggested_people,
                        lambda m: rx.el.p(m.name, rx.cond(m.city != "", " · " + m.city, ""),
                                          class_name="small secondary"),
                    ),
                    rx.el.p(t("No one at your level yet. Invite a friend to practise together."),
                            class_name="small secondary"),
                ),
                link("/connect", t("Open Connect"), class_name="btn btn-sm", style={"align-self": "flex-start"}),
            ),
            class_name="list",
        ),
    )


def plan_page() -> rx.Component:
    return layout(
        "plan",
        rx.el.header(
            rx.el.div(
                rx.el.p(t("Training plan"), class_name="eyebrow"),
                rx.el.h1(PlanState.goal_target),
                rx.el.p(PlanState.goal_level, " · ", t("due"), " ", PlanState.deadline_label,
                        class_name="small secondary", style={"margin-top": "4px"}),
            ),
            rx.el.div(
                rx.cond(
                    PlanState.confirm_goal_delete,
                    rx.el.div(
                        rx.el.p(t("Delete this goal and every session in it? Your points and streak stay."),
                                class_name="small secondary", style={"max-width": "300px"}),
                        rx.el.div(
                            button(t("Cancel"), size="sm", on_click=PlanState.set_confirm_goal_delete(False)),
                            button(t("Delete goal for good"), size="sm", variant="danger",
                                   on_click=PlanState.delete_goal),
                            class_name="row", style={"gap": "8px"},
                        ),
                        class_name="stack", style={"gap": "8px", "align-items": "flex-end"},
                    ),
                    button(t("Delete goal"), icon_name="Trash", on_click=PlanState.set_confirm_goal_delete(True)),
                ),
                link("/goal", icon("Plus", 18), t("New goal"), class_name="btn btn-primary"),
                class_name="row wrap", style={"gap": "8px", "align-items": "flex-start"},
            ),
            class_name="page-head wrap",
        ),
        segmented([("week", t("Week")), ("month", t("Month")), ("reminders", t("Reminders"))],
                  PlanState.view, PlanState.set_view, "View"),
        rx.match(
            PlanState.view,
            ("month", month_view()),
            ("reminders", reminders_view()),
            week_view(),
        ),
        # Both columns start with a section heading, so their tops line up.
        rx.el.div(rx.el.div(health_card(), milestones(), calendar_section(), class_name="stack-lg"),
                  rx.el.div(helpers(), class_name="stack-lg"),
                  class_name="grid-2 stack-lg"),
    )
