"""CommunityState: hobby chatrooms, the composer, and people to connect with.

Messages are kept in the database, so everyone in a room sees the same
conversation, on any device, after a restart too.
"""

from __future__ import annotations

import datetime as dt

import reflex as rx

from project5 import seed, store
from project5.models import DAYS, ChatMessage, ChatRoom, Member
from project5.state.app import AppState

MAX_MESSAGE = 500


class CommunityState(AppState):
    room_id: str = ""
    draft: str = ""
    error: str = ""

    def _room_id(self) -> str:
        """The open room, if it belongs to your hobby; otherwise the room for your level."""
        ids = [r.id for r in self.rooms]
        if self.room_id in ids:
            return self.room_id
        own = f"{self.goal.hobby.lower()}-{self.goal.level.lower()}"
        return own if own in ids else (ids[0] if ids else "")

    @rx.var
    def room(self) -> ChatRoom:
        target = self._room_id()
        return next((r for r in self.rooms if r.id == target), ChatRoom("", self.goal.hobby, self.goal.level, 0))

    @rx.var(cache=False)  # read from the database, which Reflex cannot track
    def room_messages(self) -> list[ChatMessage]:
        """Newest first, times shown in the reader's own time zone."""
        out = []
        for row in store.room_messages(self._room_id()):
            when = dt.datetime.fromtimestamp(row["created"], dt.UTC).replace(tzinfo=None) \
                - dt.timedelta(minutes=self.tz_offset)
            out.append(ChatMessage(
                str(row["id"]), row["room_id"], row["author"], (row["author"][:2] or "?").upper(), row["text"],
                f"{self.texts.get(DAYS[when.weekday()], DAYS[when.weekday()])} {when:%H:%M}",
                mine=row["author_id"] == self._user_id, author_id=row["author_id"]))
        return out

    @rx.var
    def people(self) -> list[Member]:
        """People with the same hobby, your level first."""
        same = [m for m in self.members if m.hobby == self.goal.hobby]
        return sorted(same, key=lambda m: (m.level != self.goal.level, -m.points))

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
        room = self._room_id()
        if not room or not self._user_id:
            return
        store.add_message(room, self._user_id, self.profile.name, text)
        self.room_id = room
        self.draft = ""
        self.error = ""

    @rx.event
    def connect(self, member_id: str):
        if member_id in self.requested:
            self.requested = [m for m in self.requested if m != member_id]
            self._save()
            return None
        self.requested = [*self.requested, member_id]
        self._save()
        name = next((m.name for m in self.members if m.id == member_id), "")
        return rx.toast.success(self._t("Request sent to {name}.").format(name=name))


def seed_chat() -> None:
    """The sample conversations, once, for an empty database."""
    names = {m.name: m.id for m in seed.members()}
    store.seed_messages([ChatMessage(m.id, m.room_id, m.author, m.initials, m.text, m.time,
                                     author_id=names.get(m.author, "sample")) for m in seed.messages() if not m.mine])
