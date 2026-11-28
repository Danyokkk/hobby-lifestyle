"""AssistantState: the Hobby Assistant panel (typed or spoken).

With an OpenAI key it talks to the model in agents/llm.py and lets the
model change the plan through tools. A separate guard model
(agents/guard.py) checks the question before the main model sees it and the
answer before it is shown. Without a key, or if the model fails, the
offline planner (agents/assistant.py) answers.
"""

from __future__ import annotations

import copy
import dataclasses
import datetime as dt
import logging

import reflex as rx

from project5.agents import guard, habits, health, llm, web_research
from project5.agents.assistant import EXAMPLES, understand
from project5.agents.planner import MIN_SESSION_MINUTES, open_slots, slot_minutes
from project5.models import DAYS, Session
from project5.state.app import AppState, end_time, parse_day

log = logging.getLogger(__name__)

PAGES = {"today": "/", "plan": "/plan", "goal": "/goal", "connect": "/connect", "scores": "/scores",
         "profile": "/profile", "plans": "/plans"}

CHAT_EXAMPLES = ("What should I practise today?", "Cheer me up", "Plan an extra session this week",
                 "How do streak freezes work?")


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

    def _greet(self):
        """Opening the assistant with an empty chat: it speaks first, with today's coach note."""
        if self.open and not self.lines:
            note = self.coach
            self.lines = [Line("assistant", f"**{note.title}.** {note.text}")]

    @rx.event
    def set_open(self, value: bool):
        self.open = value
        self.listening = False
        self._greet()

    @rx.event
    def toggle(self):
        if self.setup_needed:  # the assistant works on a plan, which a new account does not have yet
            return rx.toast.info(self._t("Finish setup to unlock this."))
        self.open = not self.open
        self.listening = False
        self._greet()
        return None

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
            f"Local time: {self._now():%H:%M}; {self._hours_left():.1f} hours until midnight.",
            f"Daily streak: {self.streak} days (longest {self.longest_streak}). Something done today: "
            f"{'yes' if self.today_done else 'no'}. Daily practice done today: "
            f"{'yes' if self.practice_done_today else 'no'}. Streak freezes left this week: {self.freezes_left} "
            f"of {self.rules.freezes_per_week}. A freeze saved yesterday: {'yes' if self.frozen_recently else 'no'}.",
            f"Points: {self.points}, level {self.level} ({self.points_to_next_level} points to the next).",
            f"Scoring rules (set by the admin): session {self.rules.session_points} points + 1 per "
            f"{self.rules.minutes_per_bonus} min; daily practice {self.rules.practice_points} points for "
            f"{self.rules.practice_minutes} min; goal {self.rules.goal_points}; a level every "
            f"{self.rules.level_points}; {self.rules.freezes_per_week} freezes a week; at-risk warning "
            f"{self.rules.risk_hours} h before midnight.",
            "Hobby Lifestyle calendar subscribed: " + ("yes" if self.feed_on == "1" else "no")
            + ". Own calendar connected: " + ("yes" if self.ical_url else "no") + ".",
        ]
        learned = [template.format(**values) for template, values in habits.findings(self._habit_events())]
        lines.append("What the app learned from their history: " + " ".join(learned))
        notes = self.habit_notes
        if notes:
            lines.append("Notes you saved about them earlier: " + " | ".join(notes))
        busy = self._busy()
        week = [(today + dt.timedelta(days=i)).isoformat() for i in range(7)]
        busy_text = "; ".join(f"{d} " + ", ".join(f"{a // 60:02d}:{a % 60:02d}-{b // 60:02d}:{b % 60:02d}"
                                                 for a, b in busy[d]) for d in week if d in busy)
        if busy_text:
            lines.append("Busy in their own calendar (next 7 days): " + busy_text)
        lines.append("Sessions from yesterday on (id, date, time, minutes, status, title, what to do):")
        since = (today - dt.timedelta(days=1)).isoformat()
        until = (today + dt.timedelta(days=14)).isoformat()
        for s in self.sessions:
            if since <= s.date <= until:
                lines.append(f"- {s.id}, {s.date} {DAYS[dt.date.fromisoformat(s.date).weekday()]}, "
                             f"{s.start}-{end_time(s.start, s.minutes)}, {s.minutes} min, {s.status}, "
                             f"{s.title}: {s.detail}")
        problems = health.check(self.profile, self.goal, self.sessions, today, busy, self._habit_events())
        lines.append("Plan health check: " + ("no problems." if not problems else " ".join(
            f"[{i.kind}] {i.text.format(**i.values)} (fix: {i.fix})" for i in problems)))
        free = open_slots(self.profile, self.sessions, today, 14, busy=busy)
        lines.append("Free slots with no session yet (date, start, minutes available): "
                     + "; ".join(f"{d} {start} ({m} min)" for d, start, m in free[:14]))
        return "\n".join(lines)

    # ---------- tools the model can call ----------

    def _run_tool(self, name: str, args: dict, followups: list) -> str:
        today = parse_day(self.today_iso)
        session_id = str(args.get("session_id", ""))
        if name == "complete_session":
            return self.complete(session_id)
        if name == "complete_daily_practice":
            self.practice()
            return f"Daily practice done. Streak: {self.streak} days."
        if name == "add_session":
            return self._add_session(args)
        if name == "remember":
            note = str(args.get("note", "")).strip()[:200]
            if not note:
                return "Nothing to save."
            events, notes = habits.load(self.habits_json)
            if note not in notes:
                self.habits_json = habits.dump(events, [*notes, note])
                self._save()
            return "Saved. It is shown on Profile under What your assistant learned."
        if name == "show_streak":
            self.streak_open = True
            return "The streak calendar is open."
        if name == "sync_calendar":
            if not self.ical_url:
                return "No calendar is connected. They can connect one on Profile, under Google Calendar."
            followups.append(AppState.sync_calendar)
            return "Syncing their calendar now; sessions that clash will move."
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
        if name == "fix_plan_problem":
            kind = str(args.get("kind", ""))
            profile, goal, day, busy, events = self._health_args()
            sessions = copy.deepcopy(self.sessions)
            if kind == "all":
                changed = health.fix_all(profile, goal, sessions, day, busy, events)
            elif kind in health.ORDER:
                changed = health.fix(kind, profile, goal, sessions, day, busy, events)
            else:
                return "Unknown problem kind."
            if not changed:
                return "Nothing changed: no such problem now, or no free time left to fix it."
            self.sessions = sessions
            self._save()
            left = health.check(profile, goal, self.sessions, day, busy, events)
            return f"Fixed: {changed} sessions changed. Problems left: {len(left)}."
        if name == "open_page":
            page = PAGES.get(str(args.get("page")), "/")
            followups.append(rx.redirect(page))
            return f"Opened {page}."
        return "Unknown tool."

    def _add_session(self, args: dict) -> str:
        date, start = str(args.get("date", "")), str(args.get("start", ""))
        free = open_slots(self.profile, self.sessions, parse_day(self.today_iso), 14, busy=self._busy())
        for day, begin, available in free:
            if day == date and begin == start:
                try:
                    minutes = max(MIN_SESSION_MINUTES, min(int(args.get("minutes", 30)), available))
                except (TypeError, ValueError):
                    minutes = min(30, available)
                week = max(1, (dt.date.fromisoformat(date) - dt.date.fromisoformat(self.goal.start_date)).days // 7 + 1)
                number = 1 + sum(1 for s in self.sessions if s.id.startswith("x"))
                title = str(args.get("title", "")).strip()[:60] or "Extra practice"
                self.sessions = sorted([*self.sessions, Session(
                    f"x{number:02d}", week, date, start, minutes, title, str(args.get("detail", "")).strip()[:220],
                    self.resources[0].source + ": " + self.resources[0].title if self.resources else "")],
                    key=lambda s: (s.date, s.start))
                self._save()
                return f"Added {title} on {date} at {start} for {minutes} min."
        return "That time is not one of the free slots. Pick one from the list."

    def _set_last(self, text: str):
        if self.lines and self.lines[-1].who == "assistant":
            self.lines = [*self.lines[:-1], Line("assistant", text)]

    # ---------- the offline planner ----------

    def _offline(self, text: str):
        reply = understand(text, self.profile, self.sessions, parse_day(self.today_iso), self.lang, self._busy())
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
            text = str((form_data or {}).get("request") or self.draft).strip()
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

        # 1. The guard reads the question first; the main model never sees a blocked one.
        try:
            passed = await guard.allowed(text, "input")
        except Exception as exc:  # network, key, quota: nothing reaches the main model
            log.warning("Guard error: %r", exc)
            passed = None
        if not passed:
            async with self:
                self.thinking = False
                self.lines = self.lines[:-1]
                if passed is None:
                    self.lines = [*self.lines, Line("note", self._t(
                        "The assistant could not reach the AI service, so the offline planner answered."))]
                    self._offline(text)
                else:
                    self.lines = [*self.lines, Line("assistant", self._t(
                        "I can only help with your hobbies, your plan and this app. What are you practising "
                        "this week?"))]
            return

        answer = ""
        followups: list = []

        async def on_delta(delta: str):
            # Collected, not shown: the guard reads the whole answer before it appears.
            nonlocal answer
            answer += delta

        async def call_tool(name: str, args: dict) -> str:
            if name == "search_hobby_resources":
                hobby = str(args.get("hobby", "")).strip()
                query = str(args.get("query", "")).strip()
                if not hobby or not query:
                    return "Please specify a hobby and a resource query."
                return await web_research.search_text(hobby, query, lang)
            async with self:
                return self._run_tool(name, args, followups)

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
        # 2. The guard reads the answer before it is shown.
        if error is None and answer:
            try:
                shown = await guard.allowed(answer, "output")
            except Exception as exc:
                log.warning("Guard error: %r", exc)
                shown = False
            if not shown:
                answer = self._t("Sorry, I cannot help with that. Ask me about your hobby or your plan.")
                new_id = ""  # start the next turn without the blocked answer in the model's memory
        async with self:
            self.thinking = False
            if error is None:
                self._response_id = new_id
                self._set_last(answer or self._t("Done."))
            else:
                log.warning("Hobby Assistant error: %r", error)
                # A half answer was never checked by the guard, so it is not shown.
                self.lines = self.lines[:-1]
                self.lines = [*self.lines, Line("note", self._t(
                    "The assistant could not reach the AI service, so the offline planner answered."))]
                self._offline(text)
        for event in followups:
            yield event

