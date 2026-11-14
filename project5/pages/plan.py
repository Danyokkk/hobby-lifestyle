"""Plan: weekly practice schedule (week / month timetable), reminders,
milestones, and what each helper contributed."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.layout import layout
from project5.components.ui import empty_state, icon_button, link, section, segmented, switch, tag
from project5.models import DAYS
from project5.state import PlanState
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
        custom_attrs={"aria-label": s.title + ", " + s.start + ", " + s.status},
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
                rx.el.span("Rest", class_name="small muted", style={"padding": "10px 0"}),
            ),
            class_name="stack",
            style={"gap": "6px"},
        ),
        class_name=rx.cond(day.is_today, "day today", "day"),
    )


def week_view():
    return rx.el.div(
        rx.el.div(
            icon_button("CaretLeft", "Previous week", on_click=PlanState.shift_week(-1)),
            rx.el.div(
                rx.el.p(PlanState.week_title, class_name="small", style={"font-weight": "600"}),
                rx.el.p(PlanState.week_milestone, class_name="small secondary"),
                class_name="grow",
                style={"text-align": "center"},
            ),
            icon_button("CaretRight", "Next week", on_click=PlanState.shift_week(1)),
            class_name="row",
        ),
        rx.el.div(rx.foreach(PlanState.week_days, day_column), class_name="week"),
        rx.el.div(
            rx.el.button("Back to this week", class_name="chip", type="button", on_click=PlanState.this_week),
            rx.el.span("Tap a session to move, skip or reschedule it.", class_name="small muted"),
            class_name="row wrap",
        ),
        class_name="stack",
    )


# ---------- month ----------

def month_cell(cell: MonthCell):
    classes = rx.cond(cell.is_today, "cell today", rx.cond(cell.in_month, "cell", "cell out"))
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
        custom_attrs={"aria-label": cell.iso + ": " + cell.planned.to_string() + " sessions"},
    )


def month_view():
    return rx.el.div(
        rx.el.div(
            icon_button("CaretLeft", "Previous month", on_click=PlanState.shift_month(-1)),
            rx.el.p(PlanState.month_title, class_name="grow", style={"text-align": "center", "font-weight": "600"}),
            icon_button("CaretRight", "Next month", on_click=PlanState.shift_month(1)),
            class_name="row",
        ),
        rx.el.div(
            *[rx.el.span(d, class_name="month-head") for d in DAYS],
            rx.foreach(PlanState.month_cells, month_cell),
            class_name="month card",
        ),
        rx.el.div(
            rx.el.span(rx.el.span(class_name="dot filled"), "Done", class_name="row tiny secondary", style={"gap": "6px"}),
            rx.el.span(rx.el.span(class_name="dot"), "Planned", class_name="row tiny secondary", style={"gap": "6px"}),
            rx.el.span("Tap a day to open its week.", class_name="tiny muted"),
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
            rx.el.p("Notify ", rx.el.span(r.when, class_name="mono"), class_name="small secondary"),
            rx.el.p(r.session_time, class_name="tiny muted mono"),
            class_name="grow",
        ),
        switch(r.enabled, lambda value: PlanState.set_reminder(r.session_id, value), "Reminder for " + r.title),
        class_name="list-row",
    )


def reminders_view():
    return rx.el.div(
        rx.el.p(
            PlanState.reminders_on, " reminders on in this plan. Next 7 days below; each arrives 15 minutes before.",
            class_name="small secondary",
        ),
        rx.cond(
            PlanState.reminders.length() > 0,
            rx.el.div(rx.foreach(PlanState.reminders, reminder_row), class_name="list"),
            rx.el.div(empty_state("BellSlash", "No upcoming sessions",
                                  "Reminders appear here for the next 7 days."), class_name="card"),
        ),
        class_name="stack",
    )


# ---------- milestones and helpers ----------

def milestones():
    def row(m):
        return rx.el.div(
            rx.el.span("W", m.week, class_name="mono small muted", style={"width": "32px"}),
            rx.el.div(
                rx.el.p(m.title, style={"font-weight": "500"}),
                rx.el.p(m.detail, class_name="small secondary"),
                class_name="grow",
            ),
            rx.cond(
                m.week < PlanState.current_week,
                tag(icon("Check", 12, "bold"), "Past"),
                rx.cond(m.week == PlanState.current_week, tag(icon("ArrowRight", 12), "This week"), rx.fragment()),
            ),
            class_name="list-row",
        )

    return section("Weekly milestones", rx.el.div(rx.foreach(PlanState.milestones, row), class_name="list"))


def helpers():
    def role(icon_name: str, name: str, what: str, *body):
        return rx.el.div(
            rx.el.span(icon(icon_name, 20), class_name="role-icon"),
            rx.el.div(
                rx.el.div(rx.el.h3(name), rx.el.span(what, class_name="tiny muted"), class_name="between"),
                *body,
                class_name="grow stack",
                style={"gap": "6px"},
            ),
            class_name="role",
        )

    return section(
        "How this plan was built",
        rx.el.div(
            role(
                "MagnifyingGlass", "Researcher", "Guides and resources",
                rx.foreach(
                    PlanState.resources,
                    lambda r: rx.el.p(rx.el.span(r.kind, class_name="tag"), " ", r.source, ": ", r.title,
                                      class_name="small secondary"),
                ),
            ),
            role(
                "CalendarPlus", "Planner", "Sessions in your timetable",
                rx.el.p(PlanState.sessions.length(), " sessions over ", PlanState.plan_weeks,
                        " weeks, placed only in your free slots.", class_name="small secondary"),
                link("/profile", "Edit free time", class_name="btn btn-sm", style={"align-self": "flex-start"}),
            ),
            role(
                "UsersThree", "Connector", "People at your level",
                rx.foreach(
                    PlanState.suggested_people,
                    lambda m: rx.el.p(m.name, " · ", m.level, " · ", m.city, class_name="small secondary"),
                ),
                link("/community", "Open community", class_name="btn btn-sm", style={"align-self": "flex-start"}),
            ),
            class_name="list",
        ),
    )


def plan_page() -> rx.Component:
    return layout(
        "plan",
        rx.el.header(
            rx.el.div(
                rx.el.p("Training plan", class_name="eyebrow"),
                rx.el.h1(PlanState.goal.target),
                rx.el.p(PlanState.goal.level, " · ", PlanState.plan_weeks, " weeks · due ",
                        PlanState.deadline_label, class_name="small secondary", style={"margin-top": "4px"}),
            ),
            link("/goal", icon("Plus", 18), "New goal", class_name="btn btn-primary"),
            class_name="page-head wrap",
        ),
        segmented([("week", "Week"), ("month", "Month"), ("reminders", "Reminders")],
                  PlanState.view, PlanState.set_view, "Timetable view"),
        rx.match(
            PlanState.view,
            ("month", month_view()),
            ("reminders", reminders_view()),
            week_view(),
        ),
        rx.el.div(milestones(), helpers(), class_name="grid-2 stack-lg"),
    )

