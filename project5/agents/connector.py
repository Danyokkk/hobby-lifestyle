"""Connector: suggests people with the same hobby and a similar level.

Only public profile fields are used (name, hobby, level, points). Nobody's
timetable or plan is ever read here.
"""

from __future__ import annotations

from project5.models import LEVELS, Member


def suggest_people(hobby: str, level: str, members: list[Member], limit: int = 4) -> list[Member]:
    """Same hobby first; within it, the closest level, then most active."""
    my_level = LEVELS.index(level) if level in LEVELS else 0

    def distance(member: Member) -> tuple[int, int]:
        their_level = LEVELS.index(member.level) if member.level in LEVELS else 0
        return (abs(their_level - my_level), -member.points)

    same_hobby = [m for m in members if m.hobby == hobby and m.show_on_leaderboard]
    close = [m for m in same_hobby if distance(m)[0] <= 1]
    return sorted(close, key=distance)[:limit]
