"""The daily streak: days in a row with at least one thing done.

A day counts when you finished a session that day or ticked off the
10-minute daily practice. Today does not break the streak until it is over:
if nothing is done yet, the streak shows the days up to yesterday.
"""

from __future__ import annotations

import datetime as dt

DAILY_PRACTICE_MINUTES = 10
DAILY_PRACTICE_POINTS = 5


def daily_streak(active_days: set[str], today: dt.date) -> int:
    """Count the run of active days ending today (or yesterday)."""
    day = today if today.isoformat() in active_days else today - dt.timedelta(days=1)
    count = 0
    while day.isoformat() in active_days:
        count += 1
        day -= dt.timedelta(days=1)
    return count
