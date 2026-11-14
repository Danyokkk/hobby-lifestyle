"""AssistantState: the 'talk to your planner' panel behind the voice button."""

from __future__ import annotations

import dataclasses
import datetime as dt

import reflex as rx

from project5.agents.assistant import EXAMPLES, understand
from project5.agents.planner import slot_minutes
from project5.models import DAYS
from project5.state.app import AppState, parse_day


@dataclasses.dataclass
class Line:
    who: str  # "you" | "planner"
    text: str


class AssistantState(AppState):
    open: bool = False
    draft: str = ""
    listening: bool = False
    lines: list[Line] = []

    @rx.var
    def examples(self) -> list[str]:
        return list(EXAMPLES[:4])

    @rx.event
    def set_open(self, value: bool):
        self.open = value
        self.listening = False

    @rx.event
    def toggle(self):
        self.open = not self.open
        self.listening = False

    @rx.event
    def set_draft(self, value: str):
        self.draft = value

    @rx.event
    def use_example(self, text: str):
        self.draft = text
        return AssistantState.ask

    @rx.event
    def start_listening(self):
        """Ask the browser for speech-to-text; the result comes back in heard()."""
        self.listening = True
        return rx.call_script("window.hlListen()", callback=AssistantState.heard)

    @rx.event
    def heard(self, transcript: str | None):
        self.listening = False
        if not transcript:
            return rx.toast("Speech input is not available here. Type your request instead.")
        if transcript.startswith("error:"):
            return rx.toast("Could not hear that. Try again or type it.")
        self.draft = transcript
        return AssistantState.ask

    @rx.event
    def ask(self, form_data: dict | None = None):
        text = self.draft.strip()
        if not text:
            return
        reply = understand(text, self.profile, self.sessions, parse_day(self.today_iso))
        self.lines.append(Line("you", text))
        self.lines.append(Line("planner", reply.text))
        self.draft = ""

        if reply.action == "move":
            self.move_session(reply.session_id, reply.date, reply.start, reply.minutes)
        elif reply.action == "skip":
            return AppState.skip_session(reply.session_id)
        elif reply.action == "done":
            return AppState.toggle_done(reply.session_id)
        elif reply.action == "length":
            self.profile.session_minutes = reply.minutes
            # A session can never be longer than the free slot it sits in.
            room = {(s.day, s.start): slot_minutes(s) for s in self.profile.free_slots}
            for session in self.sessions:
                if session.status == "planned" and session.date >= self.today_iso:
                    day = DAYS[dt.date.fromisoformat(session.date).weekday()]
                    available = room.get((day, session.start), session.minutes)
                    session.minutes = min(reply.minutes, available)
        elif reply.action == "reminders":
            for session in self.sessions:
                if session.status == "planned":
                    session.reminder = reply.enabled
        return None
