"""'Talk to your planner': turns a typed or spoken sentence into a change.

A small rule-based parser, so it runs offline and is easy to test. It never
edits state itself: it returns a Reply describing what to change, and the
Reflex state applies it. A language model can replace `understand` later.
"""

from __future__ import annotations

import dataclasses
import datetime as dt
import re

from project5.agents.planner import open_slots
from project5.i18n import DAYS_SHORT, tr
from project5.models import Profile, Session

WEEKDAYS = {name: i for i, name in enumerate(
    ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
)}
# Russian weekday stems (match any case ending: среда / среду, пятница / пятницу).
WEEKDAYS_RU = {"понедельник": 0, "вторник": 1, "сред": 2, "четверг": 3, "пятниц": 4, "суббот": 5,
               "воскресень": 6}
EXAMPLES = (
    "Move tonight's session to tomorrow",
    "Skip today",
    "I finished today's session",
    "Make sessions 30 minutes",
    "What's next?",
)

# Words the parser listens for, in English and Russian (word stems).
WORDS = {
    "session": ("session", "make", "заняти", "сделай"),
    "remind": ("remind", "notification", "напомин", "уведомл"),
    "off": ("off", "stop", "no ", "disable", "mute", "выкл", "отключ", "не ", "стоп", "убери"),
    "what": ("what", "next", "today", "plan", "что", "дальше", "сегодня", "план"),
    "change": ("move", "skip", "done", "finish", "push", "resched",
               "перенес", "пропус", "готов", "законч", "сделал", "выполн", "отлож"),
    "tonight": ("tonight", "today", "this evening", "сегодня", "вечер"),
    "done": ("done", "finish", "completed", "did it", "готов", "законч", "сделал", "выполн"),
    "skip": ("skip", "cancel", "пропус", "отмен"),
    "move": ("move", "push", "resched", "later", "postpone", "перенес", "отлож", "позже", "сдвин"),
}


def has(said: str, group: str) -> bool:
    return any(word in said for word in WORDS[group])


@dataclasses.dataclass
class Reply:
    """What the planner says back, plus the change to apply (if any)."""

    text: str
    action: str = "none"  # "none" | "move" | "skip" | "done" | "length" | "reminders"
    session_id: str = ""
    date: str = ""
    start: str = ""
    minutes: int = 0
    enabled: bool = True


def describe(session: Session, lang: str = "en") -> str:
    day = DAYS_SHORT[lang][dt.date.fromisoformat(session.date).weekday()]
    return tr("{title} ({day} {time}, {minutes} min)", lang).format(
        title=tr(session.title, lang), day=day, time=session.start, minutes=session.minutes)


def next_planned(sessions: list[Session], today: dt.date) -> Session | None:
    """The first planned session from today on."""
    upcoming = [s for s in sessions if s.status == "planned" and s.date >= today.isoformat()]
    return min(upcoming, key=lambda s: (s.date, s.start), default=None)


def target_day(text: str, today: dt.date) -> dt.date | None:
    """Read 'tomorrow', 'today' or a weekday name from the sentence."""
    if "tomorrow" in text or "завтра" in text:
        return today + dt.timedelta(days=1)
    for name, index in WEEKDAYS.items():
        if name in text or re.search(rf"\b{name[:3]}\b", text):
            return today + dt.timedelta(days=(index - today.weekday()) % 7 or 7)
    for stem, index in WEEKDAYS_RU.items():
        if stem in text:
            return today + dt.timedelta(days=(index - today.weekday()) % 7 or 7)
    return None


def understand(text: str, profile: Profile, sessions: list[Session], today: dt.date, lang: str = "en",
               busy: dict | None = None) -> Reply:
    said = text.lower().strip()
    example = tr(EXAMPLES[0], lang)

    def say(template: str, **values) -> str:
        return tr(template, lang).format(**values)

    if not said:
        return Reply(say("Type or say what you want to change, for example: {example}.", example=example))

    session = next_planned(sessions, today)

    # "Make sessions 30 minutes" / "Сделай занятия по 30 минут"
    length = re.search(r"(\d{2,3})\s*(?:min|minute|мин)", said)
    if length and has(said, "session"):
        minutes = int(length.group(1))
        if not 10 <= minutes <= 120:
            return Reply(say("Pick a length between 10 and 120 minutes."))
        return Reply(
            say("Done. Upcoming sessions are now up to {minutes} minutes, within your free slots.", minutes=minutes),
            action="length",
            minutes=minutes,
        )

    if has(said, "remind"):
        enabled = not has(said, "off")
        text = ("Reminders are on for all upcoming sessions." if enabled
                else "Reminders are off for all upcoming sessions.")
        return Reply(say(text), action="reminders", enabled=enabled)

    if has(said, "what") and not has(said, "change"):
        if session is None:
            return Reply(say("Nothing planned from today on. Set a new goal to get a fresh plan."))
        return Reply(say("Next up: {session}. {detail}", session=describe(session, lang),
                         detail=tr(session.detail, lang)))

    if session is None:
        return Reply(say("There is no planned session left to change."))

    # "Tonight's session" when nothing is left today: say so instead of
    # quietly changing a session on another day.
    if has(said, "tonight") and session.date != today.isoformat():
        return Reply(say("Nothing left today. Next up: {session}.", session=describe(session, lang)))

    title = tr(session.title, lang)
    if has(said, "done"):
        return Reply(say("Nice work. Marked {title} as done.", title=title), action="done", session_id=session.id)

    if has(said, "skip"):
        return Reply(say("Skipped {session}.", session=describe(session, lang)), action="skip",
                     session_id=session.id)

    if has(said, "move"):
        day = target_day(said, today) or dt.date.fromisoformat(session.date) + dt.timedelta(days=1)
        options = open_slots(profile, sessions, after=day, days=14, skip_id=session.id, busy=busy)
        if not options:
            return Reply(say("No free slot in the next two weeks. Add one in Profile, then try again."))
        date, start, available = options[0]
        when = dt.date.fromisoformat(date)
        values = {"title": title, "day": DAYS_SHORT[lang][when.weekday()], "date": when.day, "time": start}
        if when == day:
            text = say("Moved. {title} is now on {day} {date} at {time}.", **values)
        else:
            text = say("Moved. {missed} has no open slot, so {title} is now on {day} {date} at {time}.",
                       missed=DAYS_SHORT[lang][day.weekday()], **values)
        return Reply(text, action="move", session_id=session.id, date=date, start=start,
                     minutes=min(session.minutes, available))

    return Reply(say("I can move, skip or complete sessions, change their length, and switch reminders. "
                     "Try: {example}.", example=example))
