"""The app shell: sidebar on desktop, bottom tabs on phones, and the
'talk to your planner' sheet that the voice button opens on any screen."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.session import session_sheet
from project5.components.ui import link, sheet, skeleton_page
from project5.state import AppState, AssistantState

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
            link(href, icon(icon_name, 22, "fill" if key == active else "regular"), label,
                 class_name="side-link", custom_attrs=_current(key, active))
            for key, label, href, icon_name in TABS
        ],
        rx.el.div(style={"flex": "1"}),
        link("/plans", icon("Crown", 22), "Plans", class_name="side-link",
             custom_attrs=_current("plans", active)),
        rx.el.button(
            icon("Microphone", 22), "Talk to your planner",
            class_name="side-link", type="button", on_click=AssistantState.toggle,
            style={"border": "0", "background": "transparent", "cursor": "pointer", "width": "100%"},
        ),
        class_name="sidebar",
        custom_attrs={"aria-label": "Main"},
    )


def tabbar(active: str):
    return rx.el.nav(
        *[
            link(href, icon(icon_name, 24, "fill" if key == active else "regular"), label,
                 class_name="tab", custom_attrs=_current(key, active))
            for key, label, href, icon_name in TABS
        ],
        class_name="tabbar",
        custom_attrs={"aria-label": "Main"},
    )


def assistant_sheet():
    line = lambda item: rx.el.p(  # noqa: E731
        item.text,
        class_name=rx.cond(item.who == "you", "bubble line-you", "bubble"),
    )
    return sheet(
        AssistantState.open,
        AssistantState.set_open(False),
        "Talk to your planner",
        rx.cond(
            AssistantState.lines.length() > 0,
            rx.el.div(rx.foreach(AssistantState.lines, line), class_name="convo", role="log",
                      custom_attrs={"aria-live": "polite"}),
            rx.el.div(
                rx.el.p("Say or type a change. The plan updates right away.", class_name="small secondary"),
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
                custom_attrs={"aria-label": "Speak your request"},
            ),
            rx.el.input(
                value=AssistantState.draft,
                on_change=AssistantState.set_draft,
                placeholder=rx.cond(AssistantState.listening, "Listening...", "Move tonight's session to tomorrow"),
                class_name="input grow",
                name="request",
                auto_complete="off",
                custom_attrs={"aria-label": "Request for your planner"},
            ),
            rx.el.button(icon("PaperPlaneRight", 20, "fill"), type="submit", class_name="icon-btn",
                         custom_attrs={"aria-label": "Send"}),
            on_submit=AssistantState.ask,
            reset_on_submit=False,
            class_name="row",
        ),
        label="Talk to your planner",
    )


def layout(active: str, *content) -> rx.Component:
    """Wrap a page: navigation + content (or a skeleton until data is ready)."""
    return rx.el.div(
        sidebar(active),
        rx.el.main(
            rx.cond(AppState.ready, rx.fragment(*content), skeleton_page()),
            class_name="main",
        ),
        tabbar(active),
        session_sheet(),
        assistant_sheet(),
        class_name="shell",
    )
