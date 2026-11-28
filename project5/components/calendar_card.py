"""Calendars on Profile.

- Google Calendar, both ways (agents/google_calendar.py): one button, or
  nothing at all after Google sign-in. Without Google keys on the server the
  card says how to turn it on. Sessions live in a "Hobby Lifestyle"
  calendar in the user's account and changes there come back to the app.
- Other calendar apps: a read-only feed to subscribe to (Apple, Outlook), and
  any calendar's secret iCal address for busy times.
"""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.ui import button, section, t
from project5.state import AppState


def gcal_status():
    """The little tag with how the Google Calendar sync is doing."""
    return rx.match(
        AppState.gcal_state,
        ("syncing", rx.el.span(icon("ArrowsClockwise", 14), t("Syncing..."), class_name="tag row spin-icon",
                               style={"gap": "4px"})),
        ("error", rx.el.span(icon("WarningCircle", 14), t("Will retry in a minute"), class_name="tag tag-warn row",
                             style={"gap": "4px"})),
        ("reconnect", rx.el.span(icon("WarningCircle", 14), t("Access removed"), class_name="tag tag-warn row",
                                 style={"gap": "4px"})),
        ("setup", rx.el.span(icon("WarningCircle", 14), t("Not switched on yet"), class_name="tag tag-warn row",
                             style={"gap": "4px"})),
        rx.el.span(icon("CheckCircle", 14, "fill"), rx.cond(AppState.gcal_synced_label != "",
                                                             AppState.gcal_synced_label, t("On")),
                   class_name="tag tag-good row", style={"gap": "4px"}),
    )


def gcal_setup_note():
    """Shown when Google says the Calendar API is off for this app (only the server owner can fix that)."""
    return rx.cond(
        AppState.gcal_on & (AppState.gcal_state == "setup"),
        rx.el.p(icon("Info", 16), rx.el.span(
            t("Google says the Calendar API is not switched on for this app yet, so nothing can be sent to your "
              "calendar. Whoever runs the app turns it on once in Google Cloud (APIs & Services, Library, "
              "Google Calendar API, Enable), then press Sync now.")),
            class_name="row small secondary", style={"gap": "8px", "align-items": "flex-start"}),
    )


def google_card():
    status = gcal_status()
    return rx.el.div(
        rx.el.div(
            rx.el.span(icon("GoogleLogo", 20, "bold"), class_name="role-icon"),
            rx.el.div(
                rx.el.p(t("Google Calendar"), style={"font-weight": "600"}),
                rx.cond(
                    AppState.gcal_on,
                    rx.el.p(t("Two-way sync with the Hobby Lifestyle calendar in"), " ", rx.el.strong(
                        AppState.gcal_email), ". ", t("Move or delete a session there and the plan follows."),
                        class_name="small secondary"),
                    rx.el.p(t("Your sessions go into a Hobby Lifestyle calendar in your Google account and stay in "
                              "sync both ways. Sessions also move out of the way when you are busy."),
                            class_name="small secondary"),
                ),
                class_name="grow",
            ),
            rx.cond(AppState.gcal_on, status),
            class_name="row", style={"align-items": "flex-start", "gap": "12px"},
        ),
        gcal_setup_note(),
        rx.cond(
            AppState.gcal_on,
            rx.el.div(
                rx.cond(
                    AppState.gcal_state == "reconnect",
                    button(t("Connect again"), icon_name="GoogleLogo", variant="primary", size="sm",
                           on_click=AppState.connect_google),
                    button(t("Sync now"), icon_name="ArrowsClockwise", size="sm", on_click=AppState.sync_google,
                           disabled=AppState.gcal_state == "syncing"),
                ),
                button(t("Disconnect"), variant="ghost", size="sm", on_click=AppState.disconnect_google),
                class_name="row wrap", style={"gap": "8px"},
            ),
            rx.cond(
                AppState.google_on,
                rx.el.div(
                    button(t("Connect Google Calendar"), icon_name="GoogleLogo", variant="primary", size="sm",
                           on_click=AppState.connect_google),
                    rx.el.p(icon("Lock", 14), t("Only its own calendar, plus when you are busy (not what). "
                                                "Disconnect any time."), class_name="row tiny muted",
                            style={"gap": "6px", "align-items": "flex-start"}),
                    class_name="stack", style={"gap": "8px"},
                ),
                rx.el.div(
                    rx.el.p(icon("Info", 16), rx.el.span(
                        t("Google is not set up on this server yet, so the one-click connect is off. Whoever runs "
                          "the app turns it on once, in about 5 minutes:"), " ",
                        rx.el.code("python scripts/set_google.py")), class_name="row small secondary",
                        style={"gap": "8px", "align-items": "flex-start"}),
                    rx.el.p(t("Until then, a calendar link works for busy times (below)."), class_name="tiny muted"),
                    class_name="stack google-off", style={"gap": "6px"},
                ),
            ),
        ),
        class_name="card stack calendar-google",
    )


def feed_card():
    on = AppState.feed_on == "1"
    return rx.el.div(
        rx.el.div(
            rx.el.span(icon("CalendarCheck", 20), class_name="role-icon"),
            rx.el.div(
                rx.el.p(t("Subscribe in another calendar app"), style={"font-weight": "600"}),
                rx.el.p(t("Read only. Apple Calendar or Outlook fetch your plan by themselves: sessions, reminders "
                          "and a streak check-in on rest days."), class_name="small secondary"),
                class_name="grow",
            ),
            rx.cond(on, rx.el.span(icon("CheckCircle", 14, "fill"), t("On"), class_name="tag tag-good row",
                                   style={"gap": "4px"})),
            class_name="row", style={"align-items": "flex-start", "gap": "12px"},
        ),
        rx.el.div(
            button(t("Apple or Outlook"), icon_name="AppleLogo", size="sm", on_click=AppState.add_calendar_apple),
            button(t("Copy address"), icon_name="Copy", size="sm", variant="ghost", on_click=AppState.copy_feed),
            class_name="row wrap", style={"gap": "8px"},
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
                rx.el.ol(
                    rx.el.li(
                        rx.el.a(icon("ArrowSquareOut", 14), t("Open Google Calendar settings"),
                                href="https://calendar.google.com/calendar/r/settings", target="_blank",
                                rel="noopener noreferrer", class_name="btn btn-sm row", style={"gap": "6px"}),
                        rx.el.span(t("on a computer (the phone app does not show it)"), class_name="tiny muted"),
                    ),
                    rx.el.li(t("On the left, under Settings for my calendars, click your calendar.")),
                    rx.el.li(t("Click Integrate calendar and copy the Secret address in iCal format.")),
                    rx.el.li(t("Paste it here:")),
                    class_name="ical-steps small",
                ),
                rx.el.input(name="ical", type="text", class_name="input", placeholder="https://calendar.google.com/…/basic.ics",
                            auto_complete="off", required=True,
                            custom_attrs={"aria-label": t("Secret address in iCal format")}),
                button(t("Connect calendar"), variant="primary", size="sm", type="submit"),
                rx.el.details(
                    rx.el.summary(t("Outlook or Apple Calendar instead?"), class_name="tiny"),
                    rx.el.p(t("Outlook.com: Settings, Calendar, Shared calendars, Publish a calendar, pick Can view "
                              "all details, Publish, copy the ICS link."), class_name="tiny secondary"),
                    rx.el.p(t("iCloud: in Calendar on icloud.com, tap the share icon next to a calendar, turn on "
                              "Public Calendar, copy the link (webcal:// works too)."), class_name="tiny secondary"),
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
        t("Calendar"),
        google_card(),
        rx.el.details(
            rx.el.summary(t("Other calendar apps"), class_name="small"),
            rx.el.div(
                rx.cond(~AppState.gcal_on, busy_card()),
                feed_card(),
                rx.el.button(icon("DownloadSimple", 14), t("Or download the plan once (.ics)"), type="button",
                             class_name="text-btn tiny row", style={"gap": "6px"}, on_click=AppState.export_calendar),
                class_name="stack", style={"margin-top": "12px"},
            ),
            class_name="calendar-more",
            open=~AppState.google_on & ~AppState.gcal_on,
        ),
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
