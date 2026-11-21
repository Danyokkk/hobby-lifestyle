"""AssistantState: the Hobby Assistant panel (typed or spoken).

With an OpenAI key it talks to the model in agents/llm.py, streaming the
answer and letting the model change the plan through tools. Without a key,
or if the model fails, the offline planner (agents/assistant.py) answers.
"""

from __future__ import annotations

import dataclasses
import datetime as dt
import time

import reflex as rx

from project5.agents import llm
from project5.agents.assistant import EXAMPLES, understand
from project5.agents.planner import open_slots, slot_minutes
from project5.models import DAYS
from project5.state.app import AppState, end_time, parse_day

PAGES = {"today": "/", "plan": "/plan", "goal": "/goal", "community": "/community", "scores": "/scores",
         "profile": "/profile", "plans": "/plans"}

CHAT_EXAMPLES = ("What should I practise today?", "Cheer me up", "Move today's session to tomorrow",
                 "How does the streak work?")


@dataclasses.dataclass
class Line:
    who: str  # "you" | "assistant" | "note"
    text: str


class AssistantState(AppState):
    open: bool = False
    draft: str = ""
    listening: bool = False
    thinking: bool = False
    lines: list[Line] = []
    _response_id: str = ""  # backend only: where the model's memory of this chat continues

    @rx.var
    def examples(self) -> list[str]:
        return [self._t(text) for text in (CHAT_EXAMPLES if llm.enabled() else EXAMPLES[:4])]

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
        lang = "ru-RU" if self.lang == "ru" else ""
        return rx.call_script(f"window.hlListen('{lang}')", callback=AssistantState.heard)

    @rx.event
    def heard(self, transcript: str | None):
        self.listening = False
        if not transcript:
            return rx.toast(self._t("Speech input is not available here. Type your request instead."))
        if transcript.startswith("error:"):
            return rx.toast(self._t("Could not hear that. Try again or type it."))
        self.draft = transcript
        return AssistantState.ask

    # ---------- what the model knows ----------

    def _context(self) -> str:
        today = parse_day(self.today_iso)
        lines = [
            f"Today: {DAYS[today.weekday()]} {self.today_iso}. App language: {self.lang}.",
            f"Name: {self.profile.name}. Fitness: {self.profile.fitness}. "
            f"Skills: {', '.join(self.profile.skills) or 'none yet'}.",
            f"Goal: {self.goal.target} ({self.goal.hobby}, {self.goal.level}), week {self.current_week} "
            f"of {self.plan_weeks}, {self.goal_progress}% done, deadline {self.goal.deadline}. "
            f"This week's milestone: {self.current_milestone}.",
            f"Daily streak: {self.streak} days. Something done today: {'yes' if self.today_done else 'no'}. "
            f"Daily practice done today: {'yes' if self.practice_done_today else 'no'}. Points: {self.points}.",
            "Sessions from yesterday on (id, date, time, minutes, status, title, what to do):",
        ]
        since = (today - dt.timedelta(days=1)).isoformat()
        until = (today + dt.timedelta(days=14)).isoformat()
        for s in self.sessions:
            if since <= s.date <= until:
                lines.append(f"- {s.id}, {s.date} {DAYS[dt.date.fromisoformat(s.date).weekday()]}, "
                             f"{s.start}-{end_time(s.start, s.minutes)}, {s.minutes} min, {s.status}, "
                             f"{s.title}: {s.detail}")
        free = open_slots(self.profile, self.sessions, today, 14)
        lines.append("Free slots with no session yet (date, start, minutes available): "
                     + "; ".join(f"{d} {start} ({m} min)" for d, start, m in free[:14]))
        return "\n".join(lines)

    # ---------- tools the model can call ----------

    def _run_tool(self, name: str, args: dict, redirects: list[str]) -> str:
        today = parse_day(self.today_iso)
        session_id = str(args.get("session_id", ""))
        if name == "complete_session":
            return self.complete(session_id)
        if name == "complete_daily_practice":
            if self.today_iso not in self.practice_days:
                self.practice_days = [*self.practice_days, self.today_iso]
            return f"Daily practice done. Streak: {self.streak} days."
        if name == "skip_session":
            return self.skip(session_id)
        if name == "move_session":
            session = self._find(session_id)
            if session is None:
                return "No session with that id."
            for date, start, available in open_slots(self.profile, self.sessions, today, 14, session_id):
                if date == args.get("date") and start == args.get("start"):
                    self.move_session(session_id, date, start, min(session.minutes, available))
                    return f"Moved {session.title} to {date} {start}."
            return "That time is not one of the free slots. Pick one from the list."
        if name == "set_reminders":
            enabled = bool(args.get("enabled"))
            for session in self.sessions:
                if session.status == "planned":
                    session.reminder = enabled
            return f"Reminders {'on' if enabled else 'off'}."
        if name == "open_page":
            page = PAGES.get(str(args.get("page")), "/")
            redirects.append(page)
            return f"Opened {page}."
        return "Unknown tool."

    def _set_last(self, text: str):
        if self.lines and self.lines[-1].who == "assistant":
            self.lines = [*self.lines[:-1], Line("assistant", text)]

    # ---------- the offline planner ----------

    def _offline(self, text: str):
        reply = understand(text, self.profile, self.sessions, parse_day(self.today_iso), self.lang)
        self.lines = [*self.lines, Line("assistant", reply.text)]
        if reply.action == "move":
            self.move_session(reply.session_id, reply.date, reply.start, reply.minutes)
        elif reply.action == "skip":
            self.skip(reply.session_id)
        elif reply.action == "done":
            self.complete(reply.session_id)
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

    # ---------- one question ----------

    @rx.event(background=True)
    async def ask(self, form_data: dict | None = None):
        async with self:
            text = self.draft.strip()
            if not text or self.thinking:
                return
            self.draft = ""
            self.lines = [*self.lines, Line("you", text)]
            if not llm.enabled():
                self._offline(text)
                return
            self.thinking = True
            self.lines = [*self.lines, Line("assistant", "")]
            context, lang, previous = self._context(), self.lang, self._response_id

        answer = ""
        shown_at = 0.0
        redirects: list[str] = []

        async def on_delta(delta: str):
            nonlocal answer, shown_at
            answer += delta
            if time.monotonic() - shown_at > 0.05:  # update the screen ~20 times a second
                shown_at = time.monotonic()
                async with self:
                    self._set_last(answer)

        async def call_tool(name: str, args: dict) -> str:
            if name == "search_hobby_resources":
                hobby = str(args.get("hobby", "")).strip()
                query = str(args.get("query", "")).strip()
                if not hobby or not query:
                    return "Please specify a hobby and a resource query."
                return await llm.web_search_hobby(hobby, query)
            async with self:
                return self._run_tool(name, args, redirects)

        error = None
        for attempt in (previous, ""):  # if the old conversation expired, start a fresh one
            try:
                new_id = await llm.run_turn(text, context, lang, attempt, call_tool, on_delta)
                error = None
                break
            except Exception as exc:  # network, key, quota, model errors
                error = exc
                if not attempt or answer:
                    break
        async with self:
            self.thinking = False
            if error is None:
                self._response_id = new_id
                self._set_last(answer or self._t("Done."))
            else:
                print(f"Hobby Assistant error: {error!r}")
                if not answer:
                    self.lines = self.lines[:-1]
                    self.lines = [*self.lines, Line("note", self._t(
                        "The assistant could not reach the AI service, so the offline planner answered."))]
                    self._offline(text)
                else:
                    self._set_last(answer)
        for page in redirects:
            yield rx.redirect(page)