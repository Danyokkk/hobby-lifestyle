"""Profile and onboarding. Both use the same four sections: free time,
fitness, skills, session length. Onboarding shows them one at a time."""

from __future__ import annotations

import reflex as rx

from project5.components.avatar_picker import avatar_button
from project5.components.calendar_card import calendar_section, habits_section
from project5.components.icons import hobby_icon, icon
from project5.components.layout import layout
from project5.components.ui import (
    button,
    empty_state,
    error_text,
    field,
    icon_button,
    language_switch,
    link,
    progress,
    section,
    segmented,
    select,
    switch,
    t,
)
from project5.models import AVATAR_COLORS, DAYS, FITNESS_LEVELS, LEVELS, SESSION_LENGTHS, FreeSlot
from project5.state import AppState, ProfileState

FITNESS_HELP = {
    "Light": "Little regular exercise right now.",
    "Moderate": "Active a few times a week.",
    "Active": "Training most days.",
}


def identity_section():
    return section(
        t("Profile"),
        rx.el.div(
            rx.el.div(
                field(
                    t("Name"),
                    rx.el.input(
                        id="profile-name",
                        default_value=ProfileState.profile.name,
                        on_blur=ProfileState.set_profile_name,
                        max_length=28,
                        placeholder=t("Your name"),
                        class_name="input",
                    ),
                    html_for="profile-name",
                ),
                field(
                    t("City"),
                    rx.el.input(
                        id="profile-city",
                        default_value=ProfileState.profile.city,
                        on_blur=ProfileState.set_profile_city,
                        max_length=32,
                        placeholder=t("Kyiv"),
                        class_name="input",
                    ),
                    html_for="profile-city",
                ),
                style={"display": "grid", "grid-template-columns": "1fr 1fr", "gap": "10px"},
            ),
            rx.cond(
                ProfileState.goal.target != "",
                rx.el.div(
                    field(
                        t("Hobby"),
                        rx.el.div(
                            rx.el.span(hobby_icon(ProfileState.goal.hobby, 16), ProfileState.goal_hobby,
                                       class_name="row", style={"gap": "8px", "font-weight": "500"}),
                            link("/goal", t("Change with a new goal"), class_name="tiny secondary"),
                            class_name="stack", style={"gap": "4px", "padding-top": "6px"},
                        ),
                    ),
                    field(
                        t("Level"),
                        select(
                            [(lv, t(lv)) for lv in LEVELS],
                            ProfileState.goal.level,
                            ProfileState.set_profile_level,
                            id="profile-level",
                        ),
                        html_for="profile-level",
                    ),
                    style={"display": "grid", "grid-template-columns": "1fr 1fr", "gap": "10px"},
                ),
                rx.el.p(t("You pick your hobby and level when you set your goal."), class_name="small secondary"),
            ),
            error_text(ProfileState.identity_error),
            class_name="soft stack",
        ),
    )


def slot_row(slot: FreeSlot):
    return rx.el.div(
        rx.el.span(AppState.texts[slot.day], style={"width": "40px", "font-weight": "500"}),
        rx.el.span(slot.start, " - ", slot.end, class_name="mono grow secondary"),
        icon_button("Trash", t("Remove"), plain=True,
                    on_click=ProfileState.remove_slot(slot.id)),
        class_name="list-row",
    )


def free_time_section():
    return section(
        t("Weekly timetable"),
        rx.el.p(t("When are you free to practise? The planner only uses these slots."), class_name="small secondary"),
        rx.cond(
            ProfileState.slots_by_day.length() > 0,
            rx.el.div(rx.foreach(ProfileState.slots_by_day, slot_row), class_name="list"),
            rx.el.div(empty_state("CalendarBlank", t("No free time yet"), t("Add your first slot below.")),
                      class_name="card"),
        ),
        rx.el.div(
            rx.el.div(
                field(t("Day"), select([(d, t(d)) for d in DAYS], ProfileState.new_day, ProfileState.set_new_day,
                                       id="slot-day"), html_for="slot-day"),
                field(t("From"), rx.el.input(id="slot-start", type="time", default_value=ProfileState.new_start,
                                          on_change=ProfileState.set_new_start, class_name="input mono"),
                      html_for="slot-start"),
                field(t("To"), rx.el.input(id="slot-end", type="time", default_value=ProfileState.new_end,
                                        on_change=ProfileState.set_new_end, class_name="input mono"),
                      html_for="slot-end"),
                style={"display": "grid", "grid-template-columns": "1fr 1fr 1fr", "gap": "8px"},
            ),
            error_text(ProfileState.slot_error),
            rx.el.button(icon("Plus", 18), t("Add free slot"), type="button", on_click=ProfileState.add_slot,
                         class_name=rx.cond(AppState.setup_needed & ~AppState.has_free_time, "btn setup-glow",
                                            "btn")),
            class_name="soft stack",
        ),
        rx.el.p(t("Free minutes a week"), ": ", rx.el.span(ProfileState.free_minutes_week, class_name="mono"),
                class_name="small muted"),
    )


def fitness_section():
    return section(
        t("Fitness level"),
        segmented([(f, t(f)) for f in FITNESS_LEVELS], ProfileState.profile.fitness, ProfileState.set_fitness,
                  "Fitness level"),
        rx.el.p(
            rx.match(ProfileState.profile.fitness, *[(k, t(v)) for k, v in FITNESS_HELP.items()], ""),
            " ", t("Used to pace active hobbies like running."),
            class_name="small secondary",
        ),
    )


def skills_section():
    return section(
        t("Skills you already have"),
        rx.el.div(
            rx.foreach(
                ProfileState.profile.skills,
                lambda s: rx.el.span(
                    s,
                    rx.el.button(icon("X", 12, "bold"), type="button", class_name="icon-btn plain",
                                 style={"width": "20px", "height": "20px"},
                                 on_click=ProfileState.remove_skill(s),
                                 custom_attrs={"aria-label": t("Remove")}),
                    class_name="chip",
                    style={"cursor": "default", "padding-right": "6px"},
                ),
            ),
            class_name="row wrap",
            style={"gap": "8px"},
        ),
        rx.el.form(
            rx.el.input(name="skill", default_value=ProfileState.new_skill, on_change=ProfileState.set_new_skill,
                        max_length=40,
                        placeholder=t("Barre chords, 5 km run, ..."), class_name="input grow",
                        custom_attrs={"aria-label": t("New skill"), "aria-invalid": ProfileState.skill_error != ""}),
            button(t("Add"), icon_name="Plus", type="submit"),
            on_submit=ProfileState.add_skill,
            reset_on_submit=True,
            class_name="row",
        ),
        error_text(ProfileState.skill_error),
    )


def length_section():
    return section(
        t("Preferred session length"),
        segmented([(str(m), rx.el.span(m, " ", t("min"))) for m in SESSION_LENGTHS],
                  ProfileState.profile.session_minutes.to_string(), ProfileState.set_session_minutes, "Session length"),
        rx.el.p(t("Shorter slots keep their own length."), class_name="small secondary"),
    )


def privacy_section():
    return section(
        t("Privacy"),
        rx.el.div(
            rx.el.div(
                icon("Trophy", 20),
                rx.el.div(rx.el.p(t("Show me on leaderboards"), style={"font-weight": "500"}),
                          rx.el.p(t("Name, hobbies, level, points and streak. Also suggests you in Connect."),
                                 class_name="small secondary"),
                          class_name="grow"),
                switch(ProfileState.profile.show_on_leaderboard, ProfileState.set_leaderboard,
                       t("Show me on leaderboards")),
                class_name="list-row",
            ),
            rx.el.div(
                icon("UsersThree", 20),
                rx.el.div(rx.el.p(t("Friends can see my practice times"), style={"font-weight": "500"}),
                          rx.el.p(t("Session titles and times only. Never your free time or notes."),
                                  class_name="small secondary"),
                          class_name="grow"),
                switch(ProfileState.profile.share_calendar, AppState.set_share_calendar,
                       t("Friends can see my practice times")),
                class_name="list-row",
            ),
            rx.el.div(
                icon("Lock", 20),
                rx.el.p(t("Your timetable, plan and reminders are only visible to you."),
                        class_name="small secondary grow"),
                class_name="list-row",
            ),
            class_name="list",
        ),
    )


def account_section():
    return section(
        t("Account"),
        rx.el.div(
            rx.el.div(
                icon("EnvelopeSimple", 20),
                rx.el.p(rx.cond(AppState.is_demo, t("Demo account, removed after 7 days"), AppState.account_email),
                        class_name="small grow"),
                button(t("Sign out"), icon_name="SignOut", size="sm", on_click=AppState.sign_out),
                class_name="list-row",
            ),
            rx.el.div(
                icon("Trash", 20),
                rx.el.div(rx.el.p(t("Delete account"), style={"font-weight": "500"}),
                          rx.el.p(t("Removes your plan, progress, friends and the Google Calendar link for good."),
                                  class_name="small secondary"),
                          class_name="grow"),
                rx.cond(
                    ProfileState.confirm_delete,
                    rx.el.div(
                        button(t("Cancel"), size="sm", on_click=ProfileState.set_confirm_delete(False)),
                        button(t("Delete for good"), size="sm", variant="danger", on_click=AppState.delete_account),
                        class_name="row", style={"gap": "8px"},
                    ),
                    button(t("Delete"), size="sm", on_click=ProfileState.set_confirm_delete(True)),
                ),
                class_name="list-row",
            ),
            class_name="list",
        ),
    )


def language_section():
    return section(
        t("Language"),
        language_switch(),
        button(t("Replay the quick tour"), icon_name="Play", size="sm", on_click=AppState.open_tutorial),
    )


def profile_hero():
    """Who you are at a glance: avatar, name, hobby, and the numbers that matter."""
    def stat(icon_name: str, value, label: str, extra: str = ""):
        return rx.el.div(
            rx.el.span(icon(icon_name, 18, "fill"), class_name=f"hero-stat-icon {extra}".strip()),
            rx.el.span(value, class_name="mono hero-stat-num"),
            rx.el.span(label, class_name="tiny secondary"),
            class_name="hero-stat",
        )

    return rx.el.section(
        rx.el.div(
            rx.el.div(
                avatar_button("xl"),
                rx.el.div(
                    rx.el.p(t("Profile"), class_name="eyebrow"),
                    rx.el.h1(ProfileState.profile.name),
                    rx.el.p(ProfileState.identity_line, class_name="small secondary"),
                    rx.el.div(
                        rx.cond(
                            ProfileState.profile.avatar_url != "",
                            rx.el.button(t("Use initials instead of the photo"), type="button",
                                         class_name="text-btn tiny", on_click=ProfileState.use_initials),
                            rx.el.div(
                                *[rx.el.button(type="button", class_name=f"swatch c-{c}",
                                               on_click=ProfileState.set_avatar_color(c),
                                               custom_attrs={"aria-label": t("Avatar colour"),
                                                             "aria-pressed": ProfileState.profile.avatar_color == c})
                                  for c in AVATAR_COLORS],
                                class_name="row swatches", role="group",
                                custom_attrs={"aria-label": t("Avatar colour")},
                            ),
                        ),
                    ),
                    class_name="stack", style={"gap": "6px"},
                ),
                class_name="row profile-id",
            ),
            link("/onboarding", icon("MagicWand", 16),
                 rx.cond(ProfileState.profile.setup_done, t("Redo setup"), t("Run setup")),
                 class_name=rx.cond(ProfileState.profile.setup_done, "btn btn-sm",
                                    "btn btn-sm btn-primary setup-glow")),
            class_name="between profile-hero-top",
        ),
        rx.cond(
            ~ProfileState.profile.setup_done,
            rx.el.p(icon("Sparkle", 14, "fill"), t("New here? Run setup: four quick steps and the planner knows "
                                                     "when you are free."), class_name="row small setup-hint",
                    style={"gap": "6px"}),
        ),
        rx.el.div(
            stat("Fire", ProfileState.streak, t("Day streak"), "is-fire"),
            stat("Star", ProfileState.points, t("Points")),
            stat("CheckCircle", ProfileState.sessions_done_total, t("Sessions done")),
            stat("Trophy", ProfileState.goals_completed, t("Goals reached")),
            class_name="hero-stats",
        ),
        rx.el.div(
            rx.el.div(rx.el.span(t("Level"), " ", ProfileState.level, class_name="small", style={"font-weight": "600"}),
                      rx.el.span(ProfileState.points_to_next_level, " ", t("points to the next level"),
                                 class_name="tiny muted"), class_name="between"),
            progress(ProfileState.level_progress, "Level progress"),
            class_name="stack", style={"gap": "6px"},
        ),
        class_name="card profile-hero stack",
    )


def hobbies_section():
    return section(
        t("Your hobbies"),
        rx.el.p(t("Connect matches you with people by these. Your plan is for the first one."),
                class_name="small secondary"),
        rx.el.div(
            rx.cond(
                ProfileState.goal.hobby != "",
                rx.el.span(hobby_icon(ProfileState.goal.hobby, 16), ProfileState.goal_hobby, rx.el.span(t("Plan"),
                           class_name="tiny muted"), class_name="chip", custom_attrs={"aria-pressed": "true"}),
            ),
            rx.foreach(ProfileState.other_hobbies, lambda h: rx.el.button(
                hobby_icon(h, 16), AppState.texts[h], type="button", class_name="chip",
                on_click=ProfileState.toggle_hobby(h),
                custom_attrs={"aria-pressed": ProfileState.profile.hobbies.contains(h)})),
            class_name="row wrap", style={"gap": "8px"},
        ),
    )


def profile_page() -> rx.Component:
    return layout(
        "profile",
        profile_hero(),
        rx.el.div(
            rx.el.div(identity_section(), hobbies_section(), free_time_section(), calendar_section(),
                      skills_section(), habits_section(), class_name="stack-lg"),
            rx.el.div(
                language_section(),
                fitness_section(),
                length_section(),
                privacy_section(),
                section(
                    t("Subscription"),
                    link(
                        "/plans",
                        icon("Crown", 20),
                        rx.el.span(AppState.texts[ProfileState.subscription], class_name="grow",
                                   style={"font-weight": "500"}),
                        rx.el.span(t("Compare plans"), class_name="small secondary"),
                        icon("CaretRight", 16),
                        class_name="card row",
                    ),
                ),
                account_section(),
                link("/admin", icon("ShieldCheck", 16), t("Admin: scoring rules"), class_name="row small secondary",
                     style={"gap": "6px"}),
                class_name="stack-lg",
            ),
            class_name="grid-2 stack-lg",
        ),
        open_during_setup=True,
    )


def onboarding_page() -> rx.Component:
    return layout(
        "profile",
        rx.el.header(
            rx.el.div(
                rx.el.p(ProfileState.step_label, class_name="eyebrow"),
                rx.el.h1(ProfileState.step_title),
            ),
            rx.cond(ProfileState.has_free_time, link("/goal", t("Skip"), class_name="btn btn-ghost btn-sm")),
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
                    button(t("Back"), icon_name="CaretLeft", on_click=ProfileState.back_step),
                    rx.el.span()),
            rx.el.button(
                rx.cond(ProfileState.is_last_step, t("Save and set a goal"), t("Continue")),
                type="button", on_click=ProfileState.next_step,
                class_name=rx.cond(ProfileState.has_free_time, "btn btn-primary setup-glow", "btn btn-primary")),
            class_name="between",
        ),
        setup=0,
    )
