"""ScoresState: the leaderboard, filterable by hobby and level."""

from __future__ import annotations

import dataclasses

import reflex as rx

from project5.models import HOBBIES
from project5.rules import POINT_RULES
from project5.state.app import AppState


@dataclasses.dataclass
class Row:
    rank: int
    name: str
    initials: str
    detail: str  # "Guitar · Beginner · Kyiv"
    points: int
    streak: int
    is_me: bool


@dataclasses.dataclass
class PointRule:
    icon: str
    label: str
    text: str


class ScoresState(AppState):
    hobby_filter: str = "Guitar"
    level_filter: str = "Beginner"

    filters_set: bool = False

    @rx.event
    def start_page(self):
        """Fresh scores from everyone, and your own hobby and level as the first filter."""
        self._refresh_shared()
        if not self.filters_set:
            self.hobby_filter = self.goal.hobby or "All hobbies"
            self.level_filter = self.goal.level
            self.filters_set = True

    @rx.var
    def hobby_options(self) -> list[list[str]]:
        """[value, label] for the leaderboard's hobby filter: ours, then anyone's own hobbies."""
        own = sorted({m.hobby for m in self.members if m.hobby and m.hobby not in HOBBIES}
                     | ({self.goal.hobby} if self.goal.hobby and self.goal.hobby not in HOBBIES else set()))
        return [[h, self._t(h)] for h in ("All hobbies", *HOBBIES, *own)]

    @rx.event
    def set_hobby_filter(self, value: str):
        self.hobby_filter = value

    @rx.event
    def set_level_filter(self, value: str):
        self.level_filter = value

    @rx.var
    def point_rules(self) -> list[PointRule]:
        r = self.rules
        values = {"session": r.session_points, "minutes": r.minutes_per_bonus, "practice": r.practice_points,
                  "practice_minutes": r.practice_minutes, "goal": r.goal_points, "level": r.level_points,
                  "freezes": r.freezes_per_week}
        return [PointRule(i, self._t(label), self._t(text).format(**values)) for i, label, text in POINT_RULES]

    @rx.var
    def leaderboard(self) -> list[Row]:
        """Visible members matching the filters, plus the active profile if opted in."""
        entries = [
            (m.name, m.initials, f"{self._t(m.hobby)} · {self._t(m.level)} · {m.city}", m.points, m.streak, False)
            for m in self.members
            if m.show_on_leaderboard
            and self.hobby_filter in ("All hobbies", m.hobby)
            and self.level_filter in ("All levels", m.level)
        ]
        me_matches = self.hobby_filter in ("All hobbies", self.goal.hobby) and self.level_filter in (
            "All levels",
            self.goal.level,
        )
        if self.profile.show_on_leaderboard and me_matches:
            city_suffix = f" · {self.profile.city}" if getattr(self.profile, "city", "") else ""
            entries.append(
                (
                    f"{self.profile.name} ({self._t('you')})",
                    (self.profile.name[:2] or "ME").upper(),
                    f"{self._t(self.goal.hobby)} · {self._t(self.goal.level)}{city_suffix}",
                    self.points,
                    self.streak,
                    True,
                )
            )
        entries.sort(key=lambda e: -e[3])
        return [Row(i + 1, *entry) for i, entry in enumerate(entries)]
