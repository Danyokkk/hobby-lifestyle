"""Profile and onboarding. Both use the same four sections: free time,
fitness, skills, session length. Onboarding shows them one at a time."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.layout import layout
from project5.components.ui import (
    button,
    empty_state,
    error_text,
    field,
    icon_button,
    link,
    section,
    segmented,
    select,
    switch,
)
from project5.models import DAYS, FITNESS_LEVELS, SESSION_LENGTHS, FreeSlot
from project5.state import ProfileState

FITNESS_HELP = {
    "Light": "Little regular exercise right now.",
    "Moderate": "Active a few times a week.",
    "Active": "Training most days.",
}


def slot_row(slot: FreeSlot):
    return rx.el.div(
        rx.el.span(slot.day, style={"width": "40px", "font-weight": "500"}),
        rx.el.span(slot.start, " - ", slot.end, class_name="mono grow secondary"),
        icon_button("Trash", "Remove " + slot.day + " " + slot.start, plain=True,
                    on_click=ProfileState.remove_slot(slot.id)),
        class_name="list-row",
    )


def free_time_section():
    return section(
        "Weekly timetable",
        rx.el.p("When are you free to practise? The planner only uses these slots.", class_name="small secondary"),
        rx.cond(
            ProfileState.slots_by_day.length() > 0,
            rx.el.div(rx.foreach(ProfileState.slots_by_day, slot_row), class_name="list"),
            rx.el.div(empty_state("CalendarBlank", "No free time yet", "Add your first slot below."),
                      class_name="card"),
        ),
        rx.el.div(
            rx.el.div(
                field("Day", select(list(DAYS), ProfileState.new_day, ProfileState.set_new_day, id="slot-day"),
                      html_for="slot-day"),
                field("From", rx.el.input(id="slot-start", type="time", value=ProfileState.new_start,
                                          on_change=ProfileState.set_new_start, class_name="input mono"),
                      html_for="slot-start"),
                field("To", rx.el.input(id="slot-end", type="time", value=ProfileState.new_end,
                                        on_change=ProfileState.set_new_end, class_name="input mono"),
                      html_for="slot-end"),
                style={"display": "grid", "grid-template-columns": "1fr 1fr 1fr", "gap": "8px"},
            ),
            error_text(ProfileState.slot_error),
            button("Add free slot", icon_name="Plus", on_click=ProfileState.add_slot),
            class_name="soft stack",
        ),
        rx.el.p(rx.el.span(ProfileState.free_minutes_week, class_name="mono"), " free minutes a week",
                class_name="small muted"),
    )


def fitness_section():
    return section(
        "Fitness level",
        segmented([(f, f) for f in FITNESS_LEVELS], ProfileState.profile.fitness, ProfileState.set_fitness,
                  "Fitness level"),
        rx.el.p(
            rx.match(ProfileState.profile.fitness, *FITNESS_HELP.items(), ""),
            " Used to pace active hobbies like running.",
            class_name="small secondary",
        ),
    )


def skills_section():
    return section(
        "Skills you already have",
        rx.el.div(
            rx.foreach(
                ProfileState.profile.skills,
                lambda s: rx.el.span(
                    s,
                    rx.el.button(icon("X", 12, "bold"), type="button", class_name="icon-btn plain",
                                 style={"width": "20px", "height": "20px"},
                                 on_click=ProfileState.remove_skill(s),
                                 custom_attrs={"aria-label": "Remove " + s}),
                    class_name="chip",
                    style={"cursor": "default", "padding-right": "6px"},
                ),
            ),
            class_name="row wrap",
            style={"gap": "8px"},
        ),
        rx.el.form(
            rx.el.input(value=ProfileState.new_skill, on_change=ProfileState.set_new_skill,
                        placeholder="Barre chords, 5 km run, ...", class_name="input grow",
                        custom_attrs={"aria-label": "New skill", "aria-invalid": ProfileState.skill_error != ""}),
            button("Add", icon_name="Plus", type="submit"),
            on_submit=ProfileState.add_skill,
            reset_on_submit=False,
            class_name="row",
        ),
        error_text(ProfileState.skill_error),
    )


def length_section():
    return section(
        "Preferred session length",
        segmented([(str(m), f"{m} min") for m in SESSION_LENGTHS], ProfileState.profile.session_minutes.to_string(),
                  ProfileState.set_session_minutes, "Session length"),
        rx.el.p("Shorter slots keep their own length.", class_name="small secondary"),
    )


def privacy_section():
    return section(
        "Privacy",
        rx.el.div(
            rx.el.div(
                icon("Trophy", 20),
                rx.el.div(rx.el.p("Show me on leaderboards", style={"font-weight": "500"}),
                          rx.el.p("Name, level, points and streak.", class_name="small secondary"),
                          class_name="grow"),
                switch(ProfileState.profile.show_on_leaderboard, ProfileState.set_leaderboard,
                       "Show me on leaderboards"),
                class_name="list-row",
            ),
            rx.el.div(
                icon("Lock", 20),
                rx.el.p("Your timetable, plan and reminders are only visible to you.",
                        class_name="small secondary grow"),
                class_name="list-row",
            ),
            class_name="list",
        ),
    )


def profile_page() -> rx.Component:
    return layout(
        "profile",
        rx.el.header(
            rx.el.div(
                rx.el.span(ProfileState.initials, class_name="avatar me", style={"width": "56px", "height": "56px",
                                                                                 "font-size": "18px"}),
                rx.el.div(rx.el.p("Profile", class_name="eyebrow"), rx.el.h1(ProfileState.profile.name)),
                class_name="row",
                style={"gap": "16px"},
            ),
            link("/onboarding", "Run setup", class_name="btn btn-sm"),
            class_name="page-head",
        ),
        rx.el.div(
            rx.el.div(free_time_section(), skills_section(), class_name="stack-lg"),
            rx.el.div(
                fitness_section(),
                length_section(),
                privacy_section(),
                section(
                    "Subscription",
                    link(
                        "/plans",
                        icon("Crown", 20),
                        rx.el.span(ProfileState.subscription, class_name="grow", style={"font-weight": "500"}),
                        rx.el.span("Compare plans", class_name="small secondary"),
                        icon("CaretRight", 16),
                        class_name="card row",
                    ),
                ),
                class_name="stack-lg",
            ),
            class_name="grid-2 stack-lg",
        ),
    )


def onboarding_page() -> rx.Component:
    return layout(
        "profile",
        rx.el.header(
            rx.el.div(
                rx.el.p(ProfileState.step_label, class_name="eyebrow"),
                rx.el.h1(ProfileState.step_title),
            ),
            link("/", "Skip", class_name="btn btn-ghost btn-sm"),
            class_name="page-head",
        ),
        rx.match(
            ProfileState.step,
            (0, free_time_section()),
            (1, fitness_section()),
            (2, skills_section()),
            length_section(),
        ),
        rx.el.div(
            rx.cond(ProfileState.step > 0,
                    button("Back", icon_name="CaretLeft", on_click=ProfileState.back_step),
                    rx.el.span()),
            button(rx.cond(ProfileState.is_last_step, "Save and set a goal", "Continue"),
                   variant="primary", on_click=ProfileState.next_step),
            class_name="between",
        ),
    )
