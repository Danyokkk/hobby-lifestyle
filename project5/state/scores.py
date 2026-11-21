"""ScoresState: the leaderboard, filterable by hobby and level."""

from __future__ import annotations

import dataclasses

import reflex as rx

from project5.state.app import AppState, parse_day


@dataclasses.dataclass
class Row:
    rank: int
    name: str
    initials: str
    detail: str  # "Guitar · Beginner · Kyiv"
    points: int
    streak: int
    is_me: bool


class ScoresState(AppState):
    hobby_filter: str = "Guitar"
    level_filter: str = "Beginner"

    filters_set: bool = False

    @rx.event
    def start_page(self):
        """Refresh live scores from the shared store and set default filters on first visit."""
        self._refresh_shared(parse_day(self.today_iso))
        if not self.filters_set:
            self.hobby_filter = self.goal.hobby
            self.level_filter = self.goal.level
            self.filters_set = True

    @rx.event
    def reset_filters(self):
        """Snap leaderboard filters to the newly logged-in profile's hobby and level."""
        self._refresh_shared(parse_day(self.today_iso))
        self.hobby_filter = self.goal.hobby
        self.level_filter = self.goal.level
        self.filters_set = True

    @rx.event
    def set_hobby_filter(self, value: str):
        self.hobby_filter = value

    @rx.event
    def set_level_filter(self, value: str):
        self.level_filter = value

    @rx.var
    def leaderboard(self) -> list[Row]:
        """Visible members matching the filters, plus the active profile if opted in."""
        entries = [
            (m.name, m.initials, f"{self._t(m.hobby)} · {self._t(m.level)} · {m.city}", m.points, m.streak, False)
            for m in self.members
            if m.id != self.user_id
            and m.show_on_leaderboard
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