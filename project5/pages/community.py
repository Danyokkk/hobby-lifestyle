"""Community: hobby chatrooms by level, and people to practise with."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import hobby_icon, icon
from project5.components.layout import layout
from project5.components.ui import avatar, button, empty_state, error_text, section
from project5.models import ChatMessage, ChatRoom, Member
from project5.state import CommunityState


def room_chip(room: ChatRoom):
    return rx.el.button(
        hobby_icon(room.hobby, 16),
        room.hobby, " · ", room.level,
        class_name="chip",
        type="button",
        on_click=CommunityState.open_room(room.id),
        custom_attrs={"aria-pressed": CommunityState.room_id == room.id},
    )


def message(m: ChatMessage):
    return rx.el.div(
        avatar(m.initials, m.mine),
        rx.el.div(
            rx.el.p(m.author, " · ", rx.el.span(m.time, class_name="mono"), class_name="tiny muted msg-meta",
                    style={"margin-bottom": "4px"}),
            rx.el.p(m.text, class_name="bubble",
                    style={"margin-left": rx.cond(m.mine, "auto", "0")}),
            class_name="grow",
        ),
        class_name=rx.cond(m.mine, "row msg mine", "row msg"),
        style={"align-items": "flex-start"},
    )


def chat():
    return rx.el.div(
        rx.el.div(
            rx.el.div(
                rx.el.h2(CommunityState.room.hobby, " · ", CommunityState.room.level),
                rx.el.p(CommunityState.room.members, " members", class_name="small muted"),
            ),
            class_name="between",
            style={"padding": "16px 16px 0"},
        ),
        rx.cond(
            CommunityState.room_messages.length() > 0,
            rx.el.div(rx.foreach(CommunityState.room_messages, message), class_name="messages", role="log",
                      custom_attrs={"aria-live": "polite"}),
            empty_state("ChatsCircle", "No messages yet", "Say hi and share what you are practising this week."),
        ),
        rx.el.form(
            rx.el.div(
                rx.el.textarea(
                    value=CommunityState.draft,
                    on_change=CommunityState.set_draft,
                    placeholder="Message the room",
                    rows=1,
                    class_name="input",
                    custom_attrs={"aria-label": "Message", "aria-invalid": CommunityState.error != ""},
                ),
                error_text(CommunityState.error),
                rx.cond(
                    CommunityState.chars_left < 60,
                    rx.el.p(CommunityState.chars_left, " characters left", class_name="tiny muted mono"),
                ),
                class_name="grow stack",
                style={"gap": "6px"},
            ),
            rx.el.button(icon("PaperPlaneRight", 20, "fill"), type="submit", class_name="icon-btn",
                         custom_attrs={"aria-label": "Send message"}),
            on_submit=CommunityState.send,
            reset_on_submit=False,
            class_name="composer",
        ),
        class_name="list",
    )


def person(m: Member):
    requested = CommunityState.requested.contains(m.id)
    return rx.el.div(
        avatar(m.initials),
        rx.el.div(
            rx.el.p(m.name, style={"font-weight": "500"}),
            rx.el.p(m.level, " · ", m.city, " · ", rx.el.span(m.points, class_name="mono"), " pts",
                    class_name="small secondary"),
            class_name="grow",
        ),
        rx.cond(
            requested,
            button("Requested", icon_name="Check", size="sm", on_click=CommunityState.connect(m.id)),
            button("Connect", icon_name="UserPlus", size="sm", on_click=CommunityState.connect(m.id)),
        ),
        class_name="list-row",
    )


def community_page() -> rx.Component:
    return layout(
        "community",
        rx.el.header(
            rx.el.div(rx.el.p("Hobby chatrooms", class_name="eyebrow"), rx.el.h1("Community")),
            class_name="page-head",
        ),
        rx.el.div(rx.foreach(CommunityState.rooms, room_chip), class_name="rooms", role="group",
                  custom_attrs={"aria-label": "Chatrooms"}),
        rx.el.div(
            chat(),
            section(
                "People at your level",
                rx.cond(
                    CommunityState.people.length() > 0,
                    rx.el.div(rx.foreach(CommunityState.people, person), class_name="list"),
                    rx.el.div(empty_state("UsersThree", "Nobody yet", "We will suggest people as they join."),
                              class_name="card"),
                ),
                rx.el.p(icon("Lock", 14), "Others see your name, level and points, never your timetable.",
                        class_name="row tiny muted", style={"gap": "6px"}),
            ),
            class_name="grid-2 stack-lg",
        ),
    )
