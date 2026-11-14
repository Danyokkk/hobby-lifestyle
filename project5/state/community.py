"""CommunityState: hobby chatrooms, the composer, and people to connect with."""

from __future__ import annotations

import datetime as dt

import reflex as rx

from project5.agents.connector import suggest_people
from project5.models import DAYS, ChatMessage, ChatRoom, Member
from project5.state.app import AppState

MAX_MESSAGE = 500


class CommunityState(AppState):
    room_id: str = "guitar-beginner"
    draft: str = ""
    error: str = ""
    requested: list[str] = []  # member ids you sent a connect request to

    @rx.var
    def room(self) -> ChatRoom:
        for room in self.rooms:
            if room.id == self.room_id:
                return room
        return ChatRoom("", "", "", 0)

    @rx.var
    def room_messages(self) -> list[ChatMessage]:
        """Newest first; the CSS flips the list so it reads top to bottom."""
        return [m for m in reversed(self.messages) if m.room_id == self.room_id]

    @rx.var
    def people(self) -> list[Member]:
        return suggest_people(self.goal.hobby, self.goal.level, self.members)

    @rx.var
    def chars_left(self) -> int:
        return MAX_MESSAGE - len(self.draft)

    @rx.event
    def open_room(self, room_id: str):
        self.room_id = room_id
        self.error = ""

    @rx.event
    def set_draft(self, value: str):
        self.draft = value
        if self.error and value.strip():
            self.error = ""

    @rx.event
    def send(self, form_data: dict | None = None):
        text = self.draft.strip()
        if not text:
            self.error = self._t("Write a message first.")
            return
        if len(text) > MAX_MESSAGE:
            self.error = self._t("Keep it under {count} characters.").format(count=MAX_MESSAGE)
            return
        now = dt.datetime.now()
        self.messages.append(
            ChatMessage(
                id=f"m{len(self.messages) + 1}-{now.timestamp():.0f}",
                room_id=self.room_id,
                author=self.profile.name,
                initials=self.profile.name[:2].upper(),
                text=text,
                time=f"{DAYS[now.weekday()]} {now:%H:%M}",
                mine=True,
            )
        )
        self.draft = ""
        self.error = ""

    @rx.event
    def connect(self, member_id: str):
        if member_id in self.requested:
            self.requested.remove(member_id)
            return None
        self.requested.append(member_id)
        name = next((m.name for m in self.members if m.id == member_id), "")
        return rx.toast.success(self._t("Request sent to {name}.").format(name=name))
