"""CommunityState: hobby chatrooms, the composer, and people to connect with."""

from __future__ import annotations

import copy
import dataclasses
import datetime as dt

import reflex as rx

from project5.models import DAYS, ChatMessage, ChatRoom, Member
from project5.state.app import _ACCOUNTS, _MEMBERS, _MESSAGES, _ROOMS, AppState, _ensure_store, parse_day

MAX_MESSAGE = 500


class CommunityState(AppState):
    room_id: str = "guitar-beginner"
    draft: str = ""
    error: str = ""
    requested: list[str] = []  # member ids you sent a connect request to

    def _effective_room_id(self) -> str:
        """Always ensures the active room belongs to the user's current hobby."""
        hobby_rooms = [r for r in _ROOMS if r.hobby == self.goal.hobby]
        if any(r.id == self.room_id for r in hobby_rooms):
            return self.room_id
        exact_id = f"{self.goal.hobby.lower()}-{self.goal.level.lower()}"
        for r in hobby_rooms:
            if r.id == exact_id:
                return r.id
        return hobby_rooms[0].id if hobby_rooms else self.room_id

    @rx.var
    def room(self) -> ChatRoom:
        _ensure_store(parse_day(self.today_iso))
        target_id = self._effective_room_id()
        for room in _ROOMS:
            if room.id == target_id:
                return room
        return ChatRoom("", self.goal.hobby, self.goal.level, 0)

    @rx.var
    def room_messages(self) -> list[ChatMessage]:
        """Newest first; only displays messages in this room from hobbyists
        who currently have this hobby selected."""
        _ensure_store(parse_day(self.today_iso))
        target_id = self._effective_room_id()
        current_hobby = self.goal.hobby
        valid_author_ids = {uid for uid, m in _MEMBERS.items() if m.hobby == current_hobby}
        valid_author_names = {m.name for m in _MEMBERS.values() if m.hobby == current_hobby}

        source = _MESSAGES if _MESSAGES else self.messages
        out: list[ChatMessage] = []
        for m in reversed(source):
            if m.room_id != target_id:
                continue
            # Only show messages from hobbyists with this hobby selected
            if m.author_id:
                if m.author_id not in valid_author_ids:
                    continue
            elif m.author not in valid_author_names:
                continue
            is_mine = (m.author_id == self.user_id) if m.author_id else (m.author == self.profile.name)
            out.append(dataclasses.replace(m, mine=is_mine))
        return out

    @rx.var
    def people(self) -> list[Member]:
        """Strictly matches other profiles who have the same hobby selected."""
        _ensure_store(parse_day(self.today_iso))
        same_hobby = [
            copy.deepcopy(m)
            for uid, m in _MEMBERS.items()
            if uid != self.user_id and m.hobby == self.goal.hobby
        ]
        same_hobby.sort(key=lambda m: (0 if m.level == self.goal.level else 1, -m.points))
        return same_hobby

    @rx.var
    def chars_left(self) -> int:
        return MAX_MESSAGE - len(self.draft)

    @rx.event
    def open_room(self, room_id: str):
        _ensure_store(parse_day(self.today_iso))
        target = next((r for r in _ROOMS if r.id == room_id), None)
        if target is not None and target.hobby == self.goal.hobby:
            self.room_id = room_id
        else:
            self.room_id = self._effective_room_id()
        self.error = ""
        self._refresh_shared()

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
        _ensure_store(parse_day(self.today_iso))
        target_id = self._effective_room_id()
        self.room_id = target_id
        new_msg = ChatMessage(
            id=f"m{len(_MESSAGES) + 1}-{now.timestamp():.0f}",
            room_id=target_id,
            author=self.profile.name,
            initials=(self.profile.name[:2] or "ME").upper(),
            text=text,
            time=f"{DAYS[now.weekday()]} {now:%H:%M}",
            mine=True,
            author_id=self.user_id,
        )
        _MESSAGES.append(copy.deepcopy(new_msg))
        self.messages = copy.deepcopy(_MESSAGES)
        self.draft = ""
        self.error = ""

    @rx.event
    def connect(self, member_id: str):
        _ensure_store(parse_day(self.today_iso))
        acc = _ACCOUNTS.get(self.user_id)
        if member_id in self.requested:
            self.requested.remove(member_id)
            if acc is not None:
                acc.requested = list(self.requested)
            return None
        self.requested.append(member_id)
        if acc is not None:
            acc.requested = list(self.requested)
        name = next((m.name for m in self.members if m.id == member_id), "")
        return rx.toast.success(self._t("Request sent to {name}.").format(name=name))