from __future__ import annotations
from datetime import date
from project5.models import Plan, Profile, Session

def is_date_cleared(sessions: list[Session]) -> bool:
    if not sessions:
        return False
    return all(s.status == "done" for s in sessions)

def calculate_streak(plan: Plan, today_iso: str | None = None) -> int:
    reference_date = today_iso or date.today().isoformat()
    sessions_by_date: dict[str, list[Session]] = {}
    
    for session in plan.sessions:
        if session.date <= reference_date:
            sessions_by_date.setdefault(session.date, []).append(session)

    streak = 0
    for day_iso in sorted(sessions_by_date.keys()):
        day_sessions = sessions_by_date[day_iso]
        if is_date_cleared(day_sessions):
            streak += 1
        elif day_iso < reference_date:
            streak //= 2
        else:
            if all(s.status == "skipped" for s in day_sessions):
                streak //= 2

    return streak