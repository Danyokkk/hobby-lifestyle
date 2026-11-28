"""Scoring and streak rules, set by the admin on the Admin page.

Every number that decides points, levels and streak freezes lives here, so
the admin can change the game without touching code. The values are kept
in DATA_DIR/rules.json (DATA_DIR defaults to ./data) and shared by every
visitor; a missing or broken file means the defaults below.
"""

from __future__ import annotations

import dataclasses
import json
import os
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]


def data_dir() -> pathlib.Path:
    path = pathlib.Path(os.getenv("DATA_DIR", "").strip() or ROOT / "data")
    path.mkdir(parents=True, exist_ok=True)
    return path


@dataclasses.dataclass
class Rules:
    session_points: int = 10  # for finishing any session
    minutes_per_bonus: int = 5  # +1 point for every this many minutes
    practice_points: int = 5  # the daily practice
    practice_minutes: int = 10  # how long the daily practice is
    goal_points: int = 150  # bonus for finishing a whole goal
    level_points: int = 500  # points needed for each new level
    freezes_per_week: int = 2  # streak freezes given every Monday
    risk_hours: int = 4  # warn this many hours before midnight
    leaderboard: bool = True  # show the leaderboard on Scores


# (field, label, smallest, largest) for the admin form and for checking input.
LIMITS = {
    "session_points": ("Points per session", 0, 1000),
    "minutes_per_bonus": ("Minutes for 1 bonus point", 1, 120),
    "practice_points": ("Points for the daily practice", 0, 1000),
    "practice_minutes": ("Daily practice length (min)", 1, 120),
    "goal_points": ("Bonus for reaching a goal", 0, 10000),
    "level_points": ("Points per level", 10, 100000),
    "freezes_per_week": ("Streak freezes per week", 0, 7),
    "risk_hours": ("Warn hours before midnight", 1, 12),
}


# (icon, what, how many): the numbers come from the admin's rules.
POINT_RULES = (
    ("CheckCircle", "Completed session", "{session} points, plus 1 for every {minutes} minutes"),
    ("Clock", "Daily practice", "{practice} points for {practice_minutes} minutes on any day"),
    ("Target", "Goal reached", "{goal} points"),
    ("Star", "Levels", "A new level every {level} points"),
    ("Fire", "Daily streak", "Days in a row with something done. Missed days use a streak freeze "
                             "({freezes} each week); with none left, it starts again."),
)


def _path() -> pathlib.Path:
    return data_dir() / "rules.json"


def load() -> Rules:
    from project5 import store  # store imports data_dir from here

    try:
        text = store.get_meta("rules")
        saved = json.loads(text if text is not None else _path().read_text())  # rules.json: before the database
    except (OSError, ValueError):
        return Rules()
    if not isinstance(saved, dict):
        return Rules()
    known = {f.name for f in dataclasses.fields(Rules)}
    rules = Rules(**{k: v for k, v in saved.items() if k in known})
    return clean(rules)


def clean(rules: Rules) -> Rules:
    """Clamp every number into its allowed range."""
    for name, (_, low, high) in LIMITS.items():
        try:
            value = int(getattr(rules, name))
        except (TypeError, ValueError):
            value = getattr(Rules(), name)
        setattr(rules, name, max(low, min(high, value)))
    rules.leaderboard = bool(rules.leaderboard)
    return rules


def save(rules: Rules) -> Rules:
    from project5 import store

    rules = clean(rules)
    store.set_meta("rules", json.dumps(dataclasses.asdict(rules)))
    return rules


def session_points(minutes: int, rules: Rules) -> int:
    """Points for one finished session: the base plus 1 per N minutes."""
    return rules.session_points + minutes // rules.minutes_per_bonus


def level(points: int, rules: Rules) -> tuple[int, int, int]:
    """(level, points into this level, points needed for the next one)."""
    return 1 + points // rules.level_points, points % rules.level_points, rules.level_points
