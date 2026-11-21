"""The daily streak, Duolingo style.

- A day runs from 00:00 to 24:00 in the user's own time zone. It counts
  when at least one thing was done that day: a finished session or the
  daily practice.
- Today never breaks the streak while it is still going: until something is
  done, the streak shows the days up to yesterday and the fire is grey.
- Streak freezes: every Monday the user gets `freezes_per_week` freezes
  (2 by default; they refill, they do not pile up). A missed day uses one
  automatically: the streak survives, but the frozen day adds nothing.
  Missed days with no freeze left end the streak.
- A few hours before midnight (risk_hours) an open day is "at risk": the
  fire starts to freeze and a countdown shows the time left.
"""

from __future__ import annotations

import dataclasses
import datetime as dt

DONE, FROZEN, MISSED, PENDING, FUTURE, NONE = "done", "frozen", "missed", "pending", "future", "none"


@dataclasses.dataclass
class StreakInfo:
    count: int  # the streak shown now
    days: dict[str, str]  # iso date -> DONE | FROZEN | MISSED | PENDING
    freezes_left: int  # freezes still unused this week
    longest: int
    today_done: bool
    frozen_recently: bool  # a freeze saved the streak yesterday


def compute(active_days: set[str], today: dt.date, freezes_per_week: int = 2) -> StreakInfo:
    """Walk from the first active day to today and replay the rules."""
    days: dict[str, str] = {}
    if not active_days:
        return StreakInfo(0, {today.isoformat(): PENDING}, freezes_per_week, 0, False, False)
    day = min(dt.date.fromisoformat(d) for d in active_days)
    count = longest = 0
    freezes = freezes_per_week
    while day < today:
        if day.weekday() == 0:
            freezes = freezes_per_week  # Monday: a fresh set
        iso = day.isoformat()
        if iso in active_days:
            count += 1
            days[iso] = DONE
        elif count > 0 and freezes > 0:
            freezes -= 1
            days[iso] = FROZEN
        else:
            count = 0
            days[iso] = MISSED
        longest = max(longest, count)
        day += dt.timedelta(days=1)
    if today.weekday() == 0:
        freezes = freezes_per_week
    done = today.isoformat() in active_days
    if done:
        count += 1
    days[today.isoformat()] = DONE if done else PENDING
    yesterday = (today - dt.timedelta(days=1)).isoformat()
    return StreakInfo(count, days, freezes, max(longest, count), done, days.get(yesterday) == FROZEN)


def daily_streak(active_days: set[str], today: dt.date, freezes_per_week: int = 0) -> int:
    """Just the number (no freezes unless asked)."""
    return compute(active_days, today, freezes_per_week).count


def status(info: StreakInfo, iso: str, today: dt.date) -> str:
    if iso > today.isoformat():
        return FUTURE
    return info.days.get(iso, NONE)


def week(info: StreakInfo, today: dt.date) -> list[tuple[str, str]]:
    """Monday..Sunday of this week: (iso date, status)."""
    monday = today - dt.timedelta(days=today.weekday())
    dates = [(monday + dt.timedelta(days=i)).isoformat() for i in range(7)]
    return [(d, status(info, d, today)) for d in dates]


def month(info: StreakInfo, year: int, month_no: int, today: dt.date) -> list[tuple[str, str]]:
    """Calendar cells for one month, Monday first; ("", "") pads the first week."""
    first = dt.date(year, month_no, 1)
    cells: list[tuple[str, str]] = [("", "")] * first.weekday()
    day = first
    while day.month == month_no:
        cells.append((day.isoformat(), status(info, day.isoformat(), today)))
        day += dt.timedelta(days=1)
    return cells
