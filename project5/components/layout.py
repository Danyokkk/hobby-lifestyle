"""The app shell: sidebar on desktop, bottom tabs on phones, the streak at
the top of every page, the quick tutorial, the account sheet, and the Hobby Assistant panel."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.install import install_sheet
from project5.components.session import session_sheet
from project5.components.streak import celebration, streak_pill, streak_sheet
from project5.components.ui import (
    avatar,
    button,
    error_text,
    field,
    language_switch,
    link,
    sheet,
    skeleton_page,
    t,
)
from project5.state import AppState, AssistantState, AuthState

TABS = (
    ("today", "Today", "/", "Sun"),
    ("plan", "Plan", "/plan", "CalendarDots"),
    ("connect", "Connect", "/connect", "UsersThree"),
    ("scores", "Scores", "/scores", "Trophy"),
    ("profile", "Profile", "/profile", "UserCircle"),
)


def _current(key: str, active: str) -> dict:
    return {"aria-current": "page"} if key == active else {}


def brand():
    """The logo: a target that draws itself in (assets/motion.js) and an arrow landing in it."""
    return rx.el.a(
        rx.el.span(
            rx.el.svg(
                rx.el.svg.circle(cx="12", cy="12", r="9", class_name="ring r1"),
                rx.el.svg.circle(cx="12", cy="12", r="5", class_name="ring r2"),
                rx.el.svg.circle(cx="12", cy="12", r="1.6", class_name="bull"),
                rx.el.svg.path(d="M12 12 L20 4 M17 4 H20 V7", class_name="dart"),
                view_box="0 0 24 24", width=20, height=20,
                custom_attrs={"aria-hidden": "true", "focusable": "false"},
            ),
            class_name="brand-mark",
        ),
        "Hobby Lifestyle",
        href="/",
        class_name="brand",
    )


def sidebar(active: str):
    return rx.el.nav(
        brand(),
        *[
            link(href, icon(icon_name, 22, "fill" if key == active else "regular"), t(label),
                 class_name="side-link", custom_attrs=_current(key, active))
            for key, label, href, icon_name in TABS
        ],
        rx.el.div(style={"flex": "1"}),
        link("/plans", icon("Crown", 22), t("Plans"), class_name="side-link",
             custom_attrs=_current("plans", active)),
        rx.el.button(
            icon("Sparkle", 22), t("Hobby Assistant"),
            class_name="side-link", type="button", on_click=AssistantState.toggle,
            style={"border": "0", "background": "transparent", "cursor": "pointer", "width": "100%"},
        ),
        rx.el.button(
            avatar(AppState.initials, me=True, photo=AppState.profile.avatar_url, color=AppState.profile.avatar_color,
                   size="sm"),
            rx.el.span(
                rx.el.span(AppState.profile.name, class_name="side-user-name"),
                rx.el.span(t("Lv"), " ", AppState.level, " · ", AppState.goal_hobby, class_name="tiny muted"),
                class_name="side-user-text",
            ),
            icon("CaretUpDown", 16),
            class_name="side-link side-user",
            type="button",
            on_click=AppState.set_account_open(True),
            custom_attrs={"aria-label": t("Account"), "aria-haspopup": "dialog"},
        ),
        class_name="sidebar",
        custom_attrs={"aria-label": "Main"},
    )


def tabbar(active: str):
    return rx.el.nav(
        *[
            link(href, icon(icon_name, 24, "fill" if key == active else "regular"), t(label),
                 class_name="tab", custom_attrs=_current(key, active))
            for key, label, href, icon_name in TABS
        ],
        class_name="tabbar",
        custom_attrs={"aria-label": "Main"},
    )


# ---------- streak, points and profile at the top ----------

def profile_pill():
    """Opens the account sheet (who is signed in, sign out)."""
    return rx.el.button(
        avatar(AppState.initials, me=True, photo=AppState.profile.avatar_url, color=AppState.profile.avatar_color),
        rx.el.span(AppState.profile.name, class_name="small pill-name", style={"fontWeight": "500"}),
        rx.el.span(icon("CaretDown", 14), class_name="pill-name"),
        type="button",
        on_click=AppState.set_account_open(True),
        class_name="points-pill profile-pill row",
        style={"gap": "8px", "cursor": "pointer", "border": "0", "paddingLeft": "6px"},
        custom_attrs={"aria-label": t("Account"), "aria-haspopup": "dialog"},
    )


def topbar():
    return rx.el.div(
        streak_pill(),
        rx.el.div(
            link("/scores", rx.el.span(AppState.points, class_name="mono"), " ", t("pts"),
                 rx.el.span(t("Lv"), " ", AppState.level, class_name="lv tiny mono"), class_name="points-pill",
                 custom_attrs={"aria-label": t("Points and level: open Scores")}),
            profile_pill(),
            class_name="row",
            style={"gap": "8px"},
        ),
        class_name="topbar",
    )


# ---------- the account sheet ----------

def account_sheet():
    keep_demo = rx.el.form(
        rx.el.p(t("Like it? Keep this progress: add an email and a password."), class_name="small secondary"),
        field(t("Email"), rx.el.input(name="email", type="email", auto_complete="email", required=True,
                                      class_name="input")),
        field(t("Password"), rx.el.input(name="password", type="password", auto_complete="new-password",
                                         required=True, min_length=8, class_name="input"),
              hint=t("At least 8 characters, letters and numbers.")),
        error_text(AuthState.auth_error),
        button(t("Keep my progress"), icon_name="FloppyDisk", variant="primary", type="submit"),
        on_submit=AuthState.keep_demo,
        class_name="stack soft",
        style={"gap": "12px"},
    )
    return sheet(
        AppState.account_open,
        AppState.set_account_open(False),
        t("Account"),
        rx.el.div(
            rx.el.div(
                avatar(AppState.initials, me=True, photo=AppState.profile.avatar_url,
                       color=AppState.profile.avatar_color, size="lg"),
                rx.el.div(
                    rx.el.p(AppState.profile.name, style={"font-weight": "600"}),
                    rx.el.p(rx.cond(AppState.is_demo, t("Demo account, removed after 7 days"), AppState.account_email),
                            class_name="small secondary"),
                    class_name="grow",
                ),
                class_name="row", style={"gap": "12px"},
            ),
            rx.cond(AppState.is_demo, keep_demo),
            rx.el.div(
                link("/profile", icon("UserCircle", 18), t("Profile and settings"), class_name="row",
                     style={"gap": "8px"}, on_click=AppState.set_account_open(False)),
                button(t("Sign out"), icon_name="SignOut", on_click=AppState.sign_out),
                class_name="between",
            ),
            class_name="stack-lg",
        ),
        label="Account",
    )


# ---------- quick tutorial ----------

TUTORIAL = (
    ("HandWaving", "Welcome to Hobby Lifestyle",
     "Your hobby plan, fitted into your free time. Pick a language to start."),
    ("Fire", "Keep the fire going",
     "Finish at least one thing every day: a session or the daily practice. Tap the fire to see your streak calendar. "
     "Two streak freezes each week cover a missed day."),
    ("CalendarDots", "Your plan",
     "Plan shows your week. Tap a session to move or skip it. Connect Google Calendar once and your sessions "
     "stay in sync both ways."),
    ("Sparkle", "Your Hobby Assistant",
     "Ask for a tip, a pep talk or what to practise, or tell it to move a session. Type or use your voice."),
)


def tutorial():
    def step(n: int, icon_name: str, title: str, text: str):
        children = [
            rx.el.span(icon(icon_name, 28), class_name="tutorial-icon"),
            rx.el.h3(t(title)),
            rx.el.p(t(text), class_name="secondary"),
        ]
        if n == 0:
            children.append(language_switch())
        return (n, rx.el.div(*children, class_name="stack tutorial-step", style={"gap": "12px"}))

    dots = rx.el.div(
        *[rx.el.span(class_name=rx.cond(AppState.tutorial_step == n, "tdot on", "tdot")) for n in range(len(TUTORIAL))],
        class_name="row", style={"gap": "6px"}, custom_attrs={"aria-hidden": "true"},
    )
    return sheet(
        AppState.tutorial_open,
        AppState.close_tutorial,
        t("Quick tour"),
        rx.match(AppState.tutorial_step, *[step(n, *item) for n, item in enumerate(TUTORIAL)], rx.fragment()),
        rx.el.div(
            dots,
            rx.el.div(
                rx.cond(
                    AppState.tutorial_step > 0,
                    button(t("Back"), on_click=AppState.tutorial_back),
                    button(t("Skip"), variant="ghost", on_click=AppState.close_tutorial),
                ),
                button(
                    rx.cond(AppState.tutorial_step == len(TUTORIAL) - 1, t("Let's start"), t("Next")),
                    variant="primary",
                    on_click=AppState.tutorial_next,
                ),
                class_name="row",
            ),
            class_name="between",
        ),
        label="Quick tour",
    )


# ---------- Hobby Assistant ----------

def assistant_sheet():
    def line(item):
        return rx.match(
            item.who,
            ("you", rx.el.p(item.text, class_name="bubble line-you")),
            ("note", rx.el.p(icon("Info", 14), item.text, class_name="row tiny muted", style={"gap": "6px"})),
            rx.cond(
                item.text == "",
                rx.el.div(rx.el.span(), rx.el.span(), rx.el.span(), class_name="bubble typing",
                          custom_attrs={"aria-label": "Thinking"}),
                rx.el.div(rx.markdown(item.text), class_name="bubble md"),
            ),
        )

    return sheet(
        AssistantState.open,
        AssistantState.set_open(False),
        t("Hobby Assistant"),
        rx.cond(
            AssistantState.lines.length() > 0,
            rx.el.div(rx.foreach(AssistantState.lines, line), class_name="convo", role="log",
                      custom_attrs={"aria-live": "polite"}),
            rx.el.div(
                rx.el.p(t("Ask for a tip, a pep talk or what to practise, or tell it to move a session."),
                        class_name="small secondary"),
                rx.el.div(
                    rx.foreach(
                        AssistantState.examples,
                        lambda text: rx.el.button(text, class_name="chip", type="button",
                                                  on_click=AssistantState.use_example(text)),
                    ),
                    class_name="row wrap",
                    style={"gap": "8px"},
                ),
                class_name="stack",
            ),
        ),
        rx.el.form(
            rx.el.button(
                icon("Microphone", 24, "fill"),
                class_name=rx.cond(AssistantState.listening, "voice-dot listening", "voice-dot"),
                type="button",
                on_click=AssistantState.start_listening,
                style={"border": "0", "cursor": "pointer", "width": "48px", "height": "48px"},
                custom_attrs={"aria-label": t("Speak")},
            ),
            rx.el.input(
                value=AssistantState.draft,
                on_change=AssistantState.set_draft,
                placeholder=rx.cond(AssistantState.listening, t("Listening..."), t("Ask anything about your hobby")),
                class_name="input grow",
                name="request",
                auto_complete="off",
                custom_attrs={"aria-label": t("Message")},
            ),
            rx.el.button(icon("PaperPlaneRight", 20, "fill"), type="submit", class_name="icon-btn",
                         disabled=AssistantState.thinking, custom_attrs={"aria-label": t("Send")}),
            on_submit=AssistantState.ask,
            reset_on_submit=False,
            class_name="row",
        ),
        label="Hobby Assistant",
    )


def layout(active: str, *content) -> rx.Component:
    """Wrap a page: navigation + content (or a skeleton until data is ready)."""
    return rx.el.div(
        sidebar(active),
        rx.el.main(
            rx.cond(AppState.ready, rx.fragment(topbar(), *content), skeleton_page()),
            class_name="main",
        ),
        tabbar(active),
        session_sheet(),
        assistant_sheet(),
        streak_sheet(),
        celebration(),
        account_sheet(),
        tutorial(),
        install_sheet(),
        # Clicked every few seconds by assets/pwa.js: keeps Google Calendar in sync while the app is open.
        rx.el.button(id="hl-tick", type="button", on_click=AppState.calendar_tick, tab_index=-1,
                     class_name="sr-only", custom_attrs={"aria-hidden": "true"}),
        class_name="shell",
        # Read by assets/streak.js: the streak freezes over in the last hours before midnight.
        custom_attrs={"data-today-done": AppState.today_done.to_string(), "data-risk-hours": AppState.rules.risk_hours,
                      "data-lang": AppState.lang, "data-gcal": AppState.gcal_on.to_string()},
    )
