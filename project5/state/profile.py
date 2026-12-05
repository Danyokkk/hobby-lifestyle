"""ProfileState: identity (name, city, preset hobby, level), timetable,
free slots, fitness, skills, session length, privacy."""

from __future__ import annotations

import datetime as dt

import reflex as rx

from project5.agents import make_plan
from project5.agents.planner import monday_of, to_minutes
from project5.models import AVATAR_COLORS, DAYS, HOBBIES, LEVELS, FreeSlot, Goal
from project5.state.app import DEFAULT_HOBBY_TARGETS, AppState, parse_day

ONBOARDING_STEPS = ("Free time", "Fitness", "Skills", "Session length")


class ProfileState(AppState):
    identity_error: str = ""
    confirm_delete: bool = False

    @rx.event
    def set_confirm_delete(self, value: bool):
        self.confirm_delete = value

    new_day: str = "Fri"
    new_start: str = "18:00"
    new_end: str = "19:00"
    slot_error: str = ""
    new_skill: str = ""
    skill_error: str = ""
    step: int = 0  # onboarding step, 0-based

    # ---------- identity, location & preset hobby editing ----------

    @rx.event
    def set_profile_name(self, value: str):
        cleaned = value.strip()
        if cleaned:
            self.profile.name = cleaned[:28]
            self._save()

    @rx.event
    def set_profile_city(self, value: str):
        cleaned = value.strip()
        if cleaned:
            self.profile.city = cleaned[:32]
            self._save()

    @rx.event
    def set_profile_hobby(self, value: str | list[str]):
        hobby = value if isinstance(value, str) else value[0]
        if hobby not in HOBBIES or hobby == self.goal.hobby:
            return None
        if not self.goal.target:
            # First choice on a new account: only remember the hobby. The goal and the plan come from New goal.
            self.goal = Goal(hobby, "", self.goal.level, "", "")
            self._save()
            return rx.toast.success(f"{self._t('Hobby')}: {self._t(hobby)}")
        today = parse_day(self.today_iso)
        start = monday_of(today)
        new_goal = Goal(
            hobby=hobby,
            target=DEFAULT_HOBBY_TARGETS.get(hobby, "Play 5 songs on guitar"),
            level=self.goal.level,
            start_date=start.isoformat(),
            deadline=(start + dt.timedelta(weeks=8, days=-1)).isoformat(),
        )
        res = make_plan(self.profile, new_goal, self.members, today)
        if res.ok and res.plan is not None:
            # Points and streak days from the old plan stay yours.
            self.earlier_points = self.points - self.rules.practice_points * len(self.practice_days)
            self.history_days = sorted(set(self.history_days) | {s.date for s in self.sessions if s.status == "done"})
            self.plan_weeks = res.plan.weeks
            self.milestones = res.plan.milestones
            self.sessions = res.plan.sessions
            self.resources = res.plan.resources
        self.goal = new_goal
        self._save()
        return rx.toast.success(f"{self._t('Hobby')}: {self._t(hobby)}")

    @rx.event
    def set_profile_level(self, value: str | list[str]):
        level = value if isinstance(value, str) else value[0]
        if level not in LEVELS or level == self.goal.level:
            return None
        self.goal.level = level
        self._save()
        return rx.toast.success(f"{self._t('Level')}: {self._t(level)}")

    # ---------- free slots ----------

    @rx.var
    def slots_by_day(self) -> list[FreeSlot]:
        return sorted(self.profile.free_slots, key=lambda s: (DAYS.index(s.day), s.start))

    @rx.var
    def free_minutes_week(self) -> int:
        return sum(to_minutes(s.end) - to_minutes(s.start) for s in self.profile.free_slots)

    @rx.event
    def set_new_day(self, value: str):
        self.new_day = value
        self.slot_error = ""

    @rx.event
    def set_new_start(self, value: str):
        self.new_start = value
        self.slot_error = ""

    @rx.event
    def set_new_end(self, value: str):
        self.new_end = value
        self.slot_error = ""

    @rx.event
    def add_slot(self):
        if not self.new_start or not self.new_end:
            self.slot_error = self._t("Pick a start and an end time.")
            return None
        start, end = to_minutes(self.new_start), to_minutes(self.new_end)
        if end - start < 15:
            self.slot_error = self._t("A slot needs at least 15 minutes, ending after it starts.")
            return None
        for slot in self.profile.free_slots:
            if slot.day == self.new_day and start < to_minutes(slot.end) and to_minutes(slot.start) < end:
                self.slot_error = self._t("Overlaps your {day} {start}-{end} slot.").format(
                    day=self._t(slot.day), start=slot.start, end=slot.end)
                return None
        number = max((int(s.id[1:]) for s in self.profile.free_slots if s.id[1:].isdigit()), default=0) + 1
        self.profile.free_slots.append(FreeSlot(f"f{number}", self.new_day, self.new_start, self.new_end))
        self.slot_error = ""
        self._save()
        return rx.toast.success(self._t("Added {day} {start}-{end}.").format(
            day=self._t(self.new_day), start=self.new_start, end=self.new_end))

    @rx.event
    def remove_slot(self, slot_id: str):
        self.profile.free_slots = [s for s in self.profile.free_slots if s.id != slot_id]
        self._save()

    # ---------- fitness, length, privacy ----------

    @rx.event
    def set_fitness(self, value: str | list[str]):
        self.profile.fitness = value if isinstance(value, str) else value[0]
        self._save()

    @rx.event
    def set_session_minutes(self, value: str | list[str]):
        chosen = value if isinstance(value, str) else value[0]
        self.profile.session_minutes = int(chosen)
        self._save()

    @rx.event
    def set_leaderboard(self, visible: bool):
        self.profile.show_on_leaderboard = visible
        self._save()
        if visible:
            return rx.toast(self._t("You appear on leaderboards again."))
        return rx.toast(self._t("You are hidden from leaderboards."))

    # ---------- skills ----------

    @rx.event
    def set_new_skill(self, value: str):
        self.new_skill = value
        self.skill_error = ""

    @rx.event
    def add_skill(self, form_data: dict | None = None):
        skill = str((form_data or {}).get("skill") or self.new_skill).strip()
        if not skill:
            self.skill_error = self._t("Type a skill, for example: Barre chords.")
            return
        if len(skill) > 40:
            self.skill_error = self._t("Keep it under 40 characters.")
            return
        if skill.lower() in (s.lower() for s in self.profile.skills):
            self.skill_error = self._t("Already on your list.")
            return
        self.profile.skills.append(skill)
        self.new_skill = ""
        self.skill_error = ""
        self._save()

    @rx.event
    def remove_skill(self, skill: str):
        self.profile.skills = [s for s in self.profile.skills if s != skill]
        self._save()

    # ---------- onboarding ----------

    @rx.var
    def step_title(self) -> str:
        return self._t(ONBOARDING_STEPS[self.step])

    @rx.var
    def step_label(self) -> str:
        return self._t("Step {step} of {total}").format(step=self.step + 1, total=len(ONBOARDING_STEPS))

    @rx.var
    def is_last_step(self) -> bool:
        return self.step == len(ONBOARDING_STEPS) - 1

    @rx.var
    def identity_line(self) -> str:
        """'Guitar · Beginner · Kyiv' under the name, leaving out what is not filled in."""
        parts = [self.goal_hobby, self._t(self.goal.level), self.profile.city]
        return " · ".join(p for p in parts if p)

    @rx.var
    def other_hobbies(self) -> list[str]:
        """Hobbies besides the current goal's, for Connect matches."""
        return [h for h in HOBBIES if h != self.goal.hobby]

    @rx.event
    def toggle_hobby(self, hobby: str):
        if hobby not in HOBBIES or hobby == self.goal.hobby:
            return
        current = [h for h in self.profile.hobbies if h != hobby]
        self.profile.hobbies = current if hobby in self.profile.hobbies else [*current, hobby]
        self._save()

    @rx.event
    def set_avatar_color(self, color: str):
        if color in AVATAR_COLORS:
            self.profile.avatar_color = color
            self._save()

    @rx.event
    def use_initials(self):
        """Stop showing the Google photo (the initials avatar instead)."""
        self.profile.avatar_url = ""
        self._save()

    @rx.event
    def start_onboarding(self):
        self.step = 0

    @rx.event
    def next_step(self):
        if self.step == 0 and not self.profile.free_slots:
            self.slot_error = self._t("Add at least one free slot so the planner has time to use.")
            return None
        if self.step < len(ONBOARDING_STEPS) - 1:
            self.step += 1
            return None
        self.profile.setup_done = True
        self._save()
        return [rx.redirect("/goal"), rx.toast.success(self._t("Profile saved. Now set a goal."))]

    @rx.event
    def back_step(self):
        if self.step > 0:
            self.step -= 1
