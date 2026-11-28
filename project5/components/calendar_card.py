"""Google Calendar, both ways, with no sign-in:

- out: the "Hobby Lifestyle" calendar, added once by URL, that the app keeps
  up to date (sessions, reminders, streak check-ins);
- in: the user's own calendar (its secret iCal address), so sessions move
  out of busy times on their own.
"""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.ui import button, section, t
from project5.state import AppState


def feed_card():
    on = AppState.feed_on == "1"
    return rx.el.div(
        rx.el.div(
            rx.el.span(icon("CalendarCheck", 20), class_name="role-icon"),
            rx.el.div(
                rx.el.p(t("Hobby Lifestyle calendar"), style={"font-weight": "600"}),
                rx.el.p(t("Add it once. Every change to your plan shows up there by itself: sessions, reminders "
                          "and a streak check-in on rest days."), class_name="small secondary"),
                class_name="grow",
            ),
            rx.cond(on, rx.el.span(icon("CheckCircle", 14, "fill"), t("On"), class_name="tag tag-good row",
                                   style={"gap": "4px"})),
            class_name="row", style={"align-items": "flex-start", "gap": "12px"},
        ),
        rx.el.div(
            button(t("Add to Google Calendar"), icon_name="GoogleLogo", variant="primary", size="sm",
                   on_click=AppState.add_calendar),
            button(t("Apple or Outlook"), icon_name="AppleLogo", size="sm", on_click=AppState.add_calendar_apple),
            button(t("Copy address"), icon_name="Copy", size="sm", variant="ghost", on_click=AppState.copy_feed),
            class_name="row wrap", style={"gap": "8px"},
        ),
        rx.cond(
            AppState.feed_is_local,
            rx.el.p(icon("Info", 14), t("Google reads this calendar over the internet, so it starts updating once "
                                        "the app runs at a public address. Apple Calendar on this computer works now."),
                    class_name="row tiny muted", style={"gap": "6px", "align-items": "flex-start"}),
            rx.el.p(icon("Info", 14), t("Google refreshes subscribed calendars every few hours."),
                    class_name="row tiny muted", style={"gap": "6px"}),
        ),
        rx.cond(on, rx.el.button(t("Stop updating this calendar"), type="button", class_name="text-btn tiny",
                                 on_click=AppState.stop_calendar)),
        class_name="card stack",
    )


def busy_card():
    connected = AppState.ical_url != ""
    return rx.el.div(
        rx.el.div(
            rx.el.span(icon("CalendarX", 20), class_name="role-icon"),
            rx.el.div(
                rx.el.p(t("Your own calendar"), style={"font-weight": "600"}),
                rx.el.p(t("Connect it and sessions move out of the way when you are busy. Read only: the app "
                          "never changes your calendar."), class_name="small secondary"),
                class_name="grow",
            ),
            class_name="row", style={"align-items": "flex-start", "gap": "12px"},
        ),
        rx.cond(
            connected,
            rx.el.div(
                rx.el.p(rx.cond(AppState.calendar_syncing, t("Syncing..."), AppState.calendar_status),
                        class_name="small"),
                rx.el.div(
                    button(t("Sync now"), icon_name="ArrowsClockwise", size="sm", on_click=AppState.sync_calendar,
                           disabled=AppState.calendar_syncing),
                    button(t("Disconnect"), variant="ghost", size="sm", on_click=AppState.disconnect_calendar),
                    class_name="row wrap", style={"gap": "8px"},
                ),
                class_name="stack",
            ),
            rx.el.form(
                rx.el.input(name="ical", type="url", class_name="input", placeholder="https://calendar.google.com/…/basic.ics",
                            auto_complete="off", required=True,
                            custom_attrs={"aria-label": t("Secret address in iCal format")}),
                button(t("Connect"), variant="primary", size="sm", type="submit"),
                rx.el.details(
                    rx.el.summary(t("Where do I find it?"), class_name="tiny"),
                    rx.el.p(t("Google Calendar on a computer: Settings, pick your calendar, Integrate calendar, "
                              "copy the Secret address in iCal format."), class_name="tiny secondary"),
                ),
                on_submit=AppState.connect_calendar,
                reset_on_submit=True,
                class_name="stack",
            ),
        ),
        class_name="card stack",
    )


def calendar_section():
    return section(
        t("Google Calendar"),
        feed_card(),
        busy_card(),
        rx.el.button(icon("DownloadSimple", 14), t("Or download the plan once (.ics)"), type="button",
                     class_name="text-btn tiny row", style={"gap": "6px"}, on_click=AppState.export_calendar),
    )


def habits_section():
    return section(
        t("What your assistant learned"),
        rx.el.div(
            rx.foreach(AppState.habit_findings, lambda text: rx.el.div(
                icon("Lightbulb", 18), rx.el.p(text, class_name="small grow"), class_name="list-row")),
            rx.foreach(AppState.habit_notes, lambda note: rx.el.div(
                icon("PushPin", 18), rx.el.p(note, class_name="small grow"),
                rx.el.button(icon("X", 14), type="button", class_name="icon-btn plain",
                             on_click=AppState.forget_note(note), custom_attrs={"aria-label": t("Forget this")}),
                class_name="list-row")),
            class_name="list",
        ),
        rx.el.p(t("Learned from what you finish, skip and move, and from what you tell the assistant. "
                  "Saved with your account; clear it any time."), class_name="tiny muted"),
        rx.el.button(t("Clear what it learned"), type="button", class_name="text-btn tiny",
                     on_click=AppState.forget_habits),
    )
