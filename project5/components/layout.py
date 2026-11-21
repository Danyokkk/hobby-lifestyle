"""The app shell: sidebar on desktop, bottom tabs on phones, the streak at
the top of every page, the quick tutorial, the profile switcher, and the Hobby Assistant panel."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.session import session_sheet
from project5.components.streak import celebration, streak_pill, streak_sheet
from project5.components.ui import avatar, button, error_text, field, link, segmented, select, sheet, skeleton_page, t
from project5.i18n import LANGS
from project5.models import HOBBIES, LEVELS
from project5.state import AppState, AssistantState
from project5.state.app import ProfileOptionView

TABS = (
    ("today", "Today", "/", "Sun"),
    ("plan", "Plan", "/plan", "CalendarDots"),
    ("community", "Community", "/community", "ChatsCircle"),
    ("scores", "Scores", "/scores", "Trophy"),
    ("profile", "Profile", "/profile", "UserCircle"),
)


def _current(key: str, active: str) -> dict:
    return {"aria-current": "page"} if key == active else {}


def sidebar(active: str):
    return rx.el.nav(
        rx.el.div(rx.el.span(icon("Target", 18, "bold"), class_name="brand-mark"), "Hobby Lifestyle", class_name="brand"),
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
            icon("UserCircle", 22),
            rx.el.span(AppState.profile.name),
            class_name="side-link",
            type="button",
            on_click=AppState.open_switcher,
            style={"border": "0", "background": "transparent", "cursor": "pointer", "width": "100%"},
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
    """Opens the multi-profile login / switcher sheet."""
    return rx.el.button(
        avatar(AppState.initials, me=True),
        rx.el.span(AppState.profile.name, class_name="small", style={"fontWeight": "500"}),
        icon("CaretDown", 14),
        type="button",
        on_click=AppState.open_switcher,
        class_name="points-pill row",
        style={"gap": "8px", "cursor": "pointer", "border": "0", "paddingLeft": "6px"},
        custom_attrs={"aria-label": t("Switch profile"), "title": t("Switch or log into another profile")},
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


# ---------- profile switcher / login sheet ----------

def profile_switcher_sheet():
    def profile_row(m: ProfileOptionView):
        return rx.el.div(
            avatar(m.initials, me=m.is_current),
            rx.el.div(
                rx.el.p(m.name, style={"fontWeight": "500"}),
                rx.el.p(
                    m.detail, " · ",
                    rx.el.span(m.points, class_name="mono"), " ", t("pts"),
                    class_name="small secondary",
                ),
                class_name="grow",
            ),
            rx.cond(
                m.is_current,
                rx.el.span(icon("Check", 14, "bold"), t("Current"), class_name="tag"),
                button(t("Log in"), size="sm", variant="primary", on_click=AppState.switch_profile(m.id)),
            ),
            class_name="list-row",
        )

    return sheet(
        AppState.switcher_open,
        AppState.close_switcher,
        t("Switch profile"),
        rx.el.div(
            rx.el.p(
                t("Log in as any profile to test chatrooms and leaderboards across tabs, or create a new profile."),
                class_name="small secondary",
            ),
            rx.el.div(
                rx.foreach(AppState.login_profile_views, profile_row),
                class_name="list",
            ),
            rx.el.hr(class_name="divider"),
            rx.el.form(
                rx.el.h3(t("Create & log into new profile")),
                rx.el.div(
                    field(
                        t("Name"),
                        rx.el.input(
                            value=AppState.new_profile_name,
                            on_change=AppState.set_new_profile_name,
                            placeholder=t("e.g. Olena"),
                            class_name="input",
                        ),
                    ),
                    field(
                        t("City"),
                        rx.el.input(
                            value=AppState.new_profile_city,
                            on_change=AppState.set_new_profile_city,
                            placeholder=t("e.g. Kyiv"),
                            class_name="input",
                        ),
                    ),
                    class_name="row",
                    style={"gap": "12px"},
                ),
                rx.el.div(
                    field(
                        t("Hobby"),
                        select([(h, t(h)) for h in HOBBIES], AppState.new_profile_hobby, AppState.set_new_profile_hobby),
                    ),
                    field(
                        t("Level"),
                        select([(lv, t(lv)) for lv in LEVELS], AppState.new_profile_level, AppState.set_new_profile_level),
                    ),
                    class_name="row",
                    style={"gap": "12px"},
                ),
                error_text(AppState.new_profile_error),
                button(t("Create & log in"), icon_name="UserPlus", variant="primary", type="submit"),
                on_submit=AppState.create_and_login_profile,
                reset_on_submit=False,
                class_name="stack",
                style={"gap": "12px"},
            ),
            class_name="stack-lg",
        ),
        label="Switch profile",
    )


# ---------- quick tutorial ----------

TUTORIAL = (
    ("HandWaving", "Welcome to Hobby Lifestyle",
     "Your hobby plan, fitted into your free time. Pick a language to start."),
    ("Fire", "Keep the fire going",
     "Finish at least one thing every day: a session or the daily practice. Tap the fire to see your streak calendar. "
     "Two streak freezes each week cover a missed day."),
    ("CalendarDots", "Your plan",
     "Plan shows your week. Tap a session to move or skip it. Add the Hobby Lifestyle calendar to Google Calendar "
     "once and it keeps itself up to date."),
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
            children.append(segmented(list(LANGS), AppState.lang, AppState.set_lang, "Language"))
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
        profile_switcher_sheet(),
        tutorial(),
        class_name="shell",
        # Read by assets/streak.js: the streak freezes over in the last hours before midnight.
        custom_attrs={"data-today-done": AppState.today_done.to_string(), "data-risk-hours": AppState.rules.risk_hours,
                      "data-lang": AppState.lang},
    )
