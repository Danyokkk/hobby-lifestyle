"""Connect: people who share your hobbies, friends, invites, and the week you
share with friends."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.layout import layout
from project5.components.ui import avatar, button, empty_state, section, switch, t
from project5.state import AppState, ConnectState
from project5.state.connect import PersonView, SharedDay, SharedItem


def hobby_chips(person: PersonView):
    return rx.el.div(
        rx.foreach(person.shared, lambda h: rx.el.span(icon("Check", 12, "bold"), h, class_name="chip-mini match")),
        rx.foreach(person.others, lambda h: rx.el.span(h, class_name="chip-mini")),
        class_name="row wrap", style={"gap": "6px"},
    )


def person_action(p: PersonView):
    return rx.match(
        p.status,
        ("pending", button(t("Requested"), icon_name="Clock", size="sm", variant="ghost",
                           on_click=ConnectState.remove(p.id))),
        ("incoming", rx.el.div(
            button(t("Accept"), icon_name="Check", size="sm", variant="primary", on_click=ConnectState.accept(p.id)),
            button(t("Decline"), size="sm", variant="ghost", on_click=ConnectState.remove(p.id)),
            class_name="row", style={"gap": "6px"})),
        ("friend", rx.el.span(icon("UsersThree", 14), t("Friend"), class_name="tag tag-good row",
                              style={"gap": "4px"})),
        button(t("Add friend"), icon_name="UserPlus", size="sm", on_click=ConnectState.add_friend(p.id)),
    )


def person_card(p: PersonView):
    return rx.el.div(
        rx.el.div(
            avatar(p.initials, photo=p.avatar, color=p.color, size="md"),
            rx.el.div(
                rx.el.p(p.name, style={"font-weight": "600"}),
                rx.el.p(p.level, " · ", p.city, " · ", icon("Fire", 12, "fill"), " ", p.streak,
                        class_name="small secondary row", style={"gap": "2px"}),
                class_name="grow",
            ),
            class_name="row", style={"gap": "12px"},
        ),
        rx.cond(
            p.shared.length() > 0,
            rx.el.p(t("You both do"), " ", rx.el.strong(p.shared.join(", ")), class_name="small"),
        ),
        hobby_chips(p),
        rx.el.div(person_action(p), class_name="row", style={"justify-content": "flex-end"}),
        class_name="card stack person-card",
    )


def friend_row(p: PersonView):
    return rx.el.div(
        avatar(p.initials, photo=p.avatar, color=p.color),
        rx.el.div(
            rx.el.p(p.name, style={"font-weight": "500"}),
            rx.el.p(p.shared.join(", "), class_name="small secondary"),
            class_name="grow",
        ),
        rx.el.span(icon("Fire", 14, "fill"), p.streak, class_name="tag row mono", style={"gap": "4px"}),
        rx.el.button(icon("UserMinus", 16), type="button", class_name="icon-btn plain",
                     on_click=ConnectState.remove(p.id), custom_attrs={"aria-label": t("Remove friend")}),
        class_name="list-row",
    )


def request_row(p: PersonView):
    return rx.el.div(
        avatar(p.initials, photo=p.avatar, color=p.color),
        rx.el.div(
            rx.el.p(p.name, style={"font-weight": "500"}),
            rx.el.p(rx.cond(p.status == "incoming", t("Wants to practise with you"), t("Waiting for an answer")),
                    class_name="small secondary"),
            class_name="grow",
        ),
        person_action(p),
        class_name="list-row",
    )


def shared_item(item: SharedItem):
    return rx.el.div(
        avatar(item.initials, me=item.mine, photo=item.avatar, color=item.color, size="xs"),
        rx.el.span(item.start, "–", item.end, class_name="mono small"),
        rx.el.span(rx.el.strong(item.who), " · ", item.title, class_name="small grow shared-title"),
        rx.cond(item.together, rx.el.span(icon("Handshake", 14), t("Same time"), class_name="tag tag-good row",
                                          style={"gap": "4px"})),
        class_name=rx.cond(item.mine, "shared-item mine", "shared-item"),
    )


def shared_day(day: SharedDay):
    return rx.el.div(
        rx.el.p(day.label, class_name=rx.cond(day.is_today, "shared-day-label today", "shared-day-label")),
        rx.cond(
            day.rows.length() > 0,
            rx.el.div(rx.foreach(day.rows, shared_item), class_name="stack", style={"gap": "6px"}),
            rx.el.p(t("Rest day"), class_name="tiny muted"),
        ),
        class_name="shared-day",
    )


def invite_card():
    return rx.el.div(
        rx.el.div(
            rx.el.span(icon("PaperPlaneTilt", 20), class_name="role-icon"),
            rx.el.div(
                rx.el.p(t("Invite a friend"), style={"font-weight": "600"}),
                rx.el.p(t("Send your link. When they open it and sign in, you are friends right away and see "
                          "each other's practice week."), class_name="small secondary"),
                class_name="grow",
            ),
            class_name="row", style={"align-items": "flex-start", "gap": "12px"},
        ),
        button(t("Share invite link"), icon_name="ShareNetwork", variant="primary", on_click=ConnectState.share_invite),
        class_name="card stack",
    )


def connect_page() -> rx.Component:
    return layout(
        "connect",
        rx.el.header(
            rx.el.div(
                rx.el.p(t("Practise with people like you"), class_name="eyebrow"),
                rx.el.h1(t("Connect")),
                rx.el.p(t("Find people who share your hobbies, add them as friends and see when you both practise."),
                        class_name="secondary"),
            ),
            class_name="page-head",
        ),
        rx.el.div(
            rx.el.div(
                rx.cond(
                    ConnectState.requests.length() > 0,
                    section(t("Friend requests"), rx.el.div(rx.foreach(ConnectState.requests, request_row),
                                                            class_name="list")),
                ),
                section(
                    t("This week with friends"),
                    rx.cond(
                        ConnectState.has_friends,
                        rx.el.div(rx.foreach(ConnectState.shared_week, shared_day), class_name="card shared-week"),
                        rx.el.div(empty_state("CalendarHeart", t("Your shared week shows up here"),
                                              t("Add a friend and you see each other's practice times, so you can "
                                                "keep each other going or practise together.")),
                                  class_name="card"),
                    ),
                    rx.el.div(
                        rx.el.div(rx.el.p(t("Friends can see my practice times"), style={"font-weight": "500"}),
                                  rx.el.p(t("Session titles and times only. Never your free time or notes."),
                                          class_name="small secondary"), class_name="grow"),
                        switch(AppState.profile.share_calendar, AppState.set_share_calendar,
                               t("Friends can see my practice times")),
                        class_name="list-row",
                    ),
                ),
                rx.cond(
                    ConnectState.friends.length() > 0,
                    section(t("Friends"), rx.el.div(rx.foreach(ConnectState.friends, friend_row), class_name="list")),
                ),
                invite_card(),
                class_name="stack-lg",
            ),
            section(
                t("Your matches"),
                rx.el.p(t("Ranked by the hobbies you share, then by level."), class_name="small secondary"),
                rx.cond(
                    ConnectState.matches.length() > 0,
                    rx.el.div(rx.foreach(ConnectState.matches, person_card), class_name="match-grid"),
                    rx.el.div(empty_state("UsersThree", t("No matches yet"),
                                          t("People who share your hobbies show up here as they join. Invite a "
                                            "friend, or add more hobbies in your profile.")),
                              class_name="card"),
                ),
                rx.el.p(icon("Lock", 14), t("Others see your name, hobbies, level and points, never your timetable."),
                        class_name="row tiny muted", style={"gap": "6px"}),
            ),
            class_name="grid-2 stack-lg",
        ),
    )
