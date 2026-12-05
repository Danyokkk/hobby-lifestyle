"""New goal: pick a hobby, a target, a level and a deadline; then watch the
Researcher, Planner, Checker and Connector build the plan, step by step."""

from __future__ import annotations

import reflex as rx

from project5.components.calendar_card import gcal_setup_note, gcal_status
from project5.components.icons import HOBBY_ICONS, icon
from project5.components.layout import layout
from project5.components.ui import button, error_text, field, link, section, segmented, t
from project5.models import HOBBIES, LEVELS
from project5.state import AppState, GoalState

ROLE_ICONS = {"Researcher": "MagnifyingGlass", "Planner": "CalendarPlus", "Checker": "ShieldCheck",
              "Connector": "UsersThree"}


def hobby_picker():
    """Our four hobbies, or "Your own": then a field for any hobby the person names."""
    return rx.el.div(
        rx.el.div(
            *[
                rx.el.button(
                    icon(HOBBY_ICONS[h], 18), t(h),
                    class_name="chip", type="button",
                    on_click=GoalState.set_hobby(h),
                    custom_attrs={"aria-pressed": ~GoalState.own_open & (GoalState.hobby == h)},
                )
                for h in HOBBIES
            ],
            rx.el.button(
                icon("Plus", 18), t("Your own"),
                class_name="chip", type="button",
                on_click=GoalState.open_own_hobby,
                custom_attrs={"aria-pressed": GoalState.own_open},
            ),
            class_name="row wrap",
            style={"gap": "8px"},
            role="group",
            custom_attrs={"aria-label": "Hobby"},
        ),
        rx.cond(
            GoalState.own_open,
            rx.el.input(
                id="own-hobby",
                key=GoalState.form_key,
                default_value=GoalState.own_hobby,
                on_change=GoalState.set_own_hobby,
                placeholder=t("Name your hobby, for example Pottery or Piano"),
                max_length=32,
                auto_focus=True,
                class_name="input",
                custom_attrs={"aria-label": t("Your own hobby")},
            ),
        ),
        class_name="stack",
        style={"gap": "10px"},
    )


def form():
    return rx.el.form(
        field(t("Hobby"), hobby_picker()),
        field(
            t("Target"),
            rx.el.div(
                # Typed text stays in the browser (default_value, not value): the server learns it as you type
                # but never writes it back, which is what made typing here feel slow and jumpy.
                rx.el.input(
                    id="target",
                    key=GoalState.form_key,
                    default_value=GoalState.target,
                    on_change=GoalState.set_target,
                    placeholder=GoalState.target_placeholder,
                    max_length=80,
                    class_name="input",
                    custom_attrs={"aria-invalid": GoalState.error != ""},
                ),
                class_name="stack",
                style={"gap": "8px", "align-items": "flex-start"},
            ),
            html_for="target",
            hint=t("Something you can check, like a number of songs or a distance."),
        ),
        field(t("Current level"), segmented([(lvl, t(lvl)) for lvl in LEVELS], GoalState.level,
                                            GoalState.set_level, "Current level")),
        field(
            t("Deadline"),
            rx.el.input(
                id="deadline",
                type="date",
                key=GoalState.form_key,
                default_value=GoalState.deadline,
                min=GoalState.min_deadline,
                max=GoalState.max_deadline,
                on_change=GoalState.set_deadline,
                class_name="input",
            ),
            html_for="deadline",
            hint=t("Between 1 and 16 weeks from today."),
        ),
        error_text(GoalState.error),
        button(
            rx.cond(GoalState.building, t("Building your plan..."), t("Build my plan")),
            icon_name="ArrowRight",
            variant="primary",
            size="block",
            type="submit",
            disabled=GoalState.building,
        ),
        on_submit=GoalState.build,
        class_name="stack-lg card",
    )


HELPERS = (
    ("Researcher", "Finds guides, videos and drills for your hobby and checks that every link opens."),
    ("Planner", "Writes your week-by-week plan and picks the days and times from the free time you set in Profile."),
    ("Checker", "Rejects any session that lands outside your free time or on top of another one, and sends it back "
                "to be fixed."),
    ("Connector", "Finds people at your level to practise with (open People to meet them)."),
)


def how_it_works():
    """Before anything is built: what is about to happen and who does what, in plain words."""
    def row(role: str, text: str):
        return rx.el.div(
            rx.el.span(icon(ROLE_ICONS[role], 20), class_name="role-icon"),
            rx.el.div(rx.el.h3(AppState.texts[role]), rx.el.p(t(text), class_name="small secondary"),
                      class_name="grow"),
            class_name="role",
        )

    return rx.cond(
        ~(GoalState.building | GoalState.finished),
        section(
            t("How your plan is made"),
            rx.el.p(t("Four helpers work for you, one after another. It takes about a minute, and you watch each "
                      "step."), class_name="small secondary"),
            rx.el.div(
                *[row(role, text) for role, text in HELPERS],
                rx.el.div(
                    rx.el.span(icon("CalendarCheck", 20), class_name="role-icon"),
                    rx.el.div(rx.el.h3(t("Your calendar")),
                              rx.el.p(t("Then every session is put on your calendar in the app, and into Google "
                                        "Calendar too if you connect it."), class_name="small secondary"),
                              class_name="grow"),
                    class_name="role",
                ),
                class_name="list",
            ),
        ),
    )


def week_card(week):
    return rx.el.div(
        rx.el.div(rx.el.p(week.label, style={"font-weight": "600"}),
                  rx.cond(week.milestone != "", rx.el.p(week.milestone, class_name="small secondary"))),
        rx.el.div(rx.foreach(week.slots, lambda slot: rx.el.span(slot, class_name="tag mono")),
                  class_name="row wrap", style={"gap": "6px"}),
        class_name="stack", style={"gap": "8px", "padding": "12px 16px"},
    )


def calendar_status():
    """Where the sessions went in Google Calendar, or how to get them there."""
    return rx.cond(
        AppState.gcal_on,
        rx.el.div(
            rx.el.div(
                rx.el.span(icon("GoogleLogo", 20, "bold"), class_name="role-icon"),
                rx.el.div(
                    rx.el.p(t("Google Calendar"), style={"font-weight": "600"}),
                    rx.el.p(t("Your sessions are sent to the Hobby Lifestyle calendar in"), " ",
                            rx.el.strong(AppState.gcal_email), ". ",
                            t("Move one there and the plan follows."), class_name="small secondary"),
                    class_name="grow",
                ),
                gcal_status(),
                class_name="row", style={"align-items": "flex-start", "gap": "12px"},
            ),
            gcal_setup_note(),
            class_name="stack",
        ),
        rx.cond(
            AppState.google_on,
            rx.el.div(
                rx.el.p(t("Want these on your phone's calendar too? Connect Google Calendar and every session is "
                          "added there."), class_name="small secondary"),
                button(t("Connect Google Calendar"), icon_name="GoogleLogo", size="sm",
                       on_click=AppState.connect_google),
                class_name="stack", style={"gap": "8px"},
            ),
            rx.el.p(t("Other calendar apps can follow your plan: open Profile, Calendar."),
                    class_name="small secondary"),
        ),
    )


def result_card():
    return rx.el.div(
        rx.el.p(icon("CheckCircle", 18, "fill"), t("Plan ready:"), " ", GoalState.goal_target,
                class_name="row", style={"gap": "8px", "font-weight": "500"}),
        rx.el.div(
            rx.el.div(rx.el.p(GoalState.plan_session_count, class_name="stat-num"), rx.el.p(t("Sessions"),
                      class_name="tiny muted"), class_name="stat"),
            rx.el.div(rx.el.p(GoalState.plan_weeks, class_name="stat-num"), rx.el.p(t("Weeks"),
                      class_name="tiny muted"), class_name="stat"),
            rx.el.div(rx.el.p(GoalState.plan_range, class_name="small", style={"font-weight": "600"}),
                      rx.el.p(t("Dates"), class_name="tiny muted"), class_name="stat",
                      style={"grid-column": "span 1"}),
            class_name="stats",
        ),
        rx.el.p(t("Each session sits inside a free slot you set in Profile, never on top of another session, and "
                  "the weekly time you chose is kept."), class_name="small secondary"),
        rx.el.h3(t("The first weeks")),
        rx.el.div(rx.foreach(GoalState.plan_preview, week_card), class_name="list"),
        rx.cond(GoalState.plan_has_more, rx.el.p(t("The rest of the weeks are in the timetable."),
                                                 class_name="tiny muted")),
        rx.el.hr(class_name="divider"),
        calendar_status(),
        rx.cond(GoalState.run_info != "", rx.el.p(GoalState.run_info, class_name="tiny muted")),
        link("/plan", t("See the timetable"), icon("ArrowRight", 18), class_name="btn btn-primary"),
        class_name="soft stack",
    )


def trace():
    def step(s):
        return rx.el.div(
            rx.el.span(
                rx.match(s.role, *[(r, icon(i, 20)) for r, i in ROLE_ICONS.items()], icon("Circle", 20)),
                class_name="role-icon",
            ),
            rx.el.div(rx.el.h3(AppState.texts[s.role]), rx.el.p(s.summary, class_name="small secondary"),
                      class_name="grow"),
            rx.cond(s.ok, icon("CheckCircle", 20, "fill"),
                    icon("WarningCircle", 20, "fill", style={"color": "var(--accent)"})),
            class_name="role appear",
        )

    def working():
        """The live line: what the helpers are doing right now."""
        return rx.el.div(
            rx.el.span(icon("CircleNotch", 20, class_name="spin"), class_name="role-icon"),
            rx.el.div(
                rx.el.p(GoalState.working, class_name="small", style={"font-weight": "500"}),
                rx.el.div(class_name="skel", style={"width": "70%", "height": "12px", "margin-top": "8px"}),
                class_name="grow",
            ),
            class_name="role",
            role="status",
        )

    return rx.cond(
        GoalState.building | GoalState.finished,
        section(
            t("Your helpers"),
            rx.el.div(
                rx.foreach(GoalState.steps, step),
                rx.cond(GoalState.building, working()),
                class_name="list",
                custom_attrs={"aria-live": "polite"},
            ),
            rx.cond(GoalState.finished, result_card()),
            id="helpers",
        ),
    )


def goal_page() -> rx.Component:
    return layout(
        "plan",
        rx.el.header(
            rx.el.div(
                rx.el.p(t("Skill goal planner"), class_name="eyebrow"),
                rx.el.h1(t("Learn a new hobby")),
                rx.el.p(t("Set a target and a deadline. We fit the training into your free time."),
                        class_name="secondary", style={"margin-top": "6px"}),
            ),
            class_name="page-head",
        ),
        rx.el.div(form(), rx.el.div(how_it_works(), trace(), class_name="stack-lg"), class_name="grid-2 stack-lg"),
        setup=1,
    )
