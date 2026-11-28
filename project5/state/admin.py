"""AdminState: the admin sets the scoring and streak rules for everyone.

The page is locked with ADMIN_PASSWORD from the environment (.env). With no
password set, nobody can change the rules from the browser.
"""

from __future__ import annotations

import dataclasses
import os
import secrets

import reflex as rx

from project5 import auth
from project5 import rules as scoring
from project5.state.app import AppState


@dataclasses.dataclass
class RuleField:
    name: str
    label: str
    value: int
    low: int
    high: int


class AdminState(AppState):
    _unlocked: bool = False  # backend only: the browser cannot set it
    unlocked_view: bool = False
    admin_error: str = ""

    @rx.var
    def admin_configured(self) -> bool:
        return bool(os.getenv("ADMIN_PASSWORD", "").strip())

    @rx.event
    def start_page(self):
        self.admin_error = ""
        self.unlocked_view = self._unlocked

    @rx.event
    def unlock(self, form: dict):
        expected = os.getenv("ADMIN_PASSWORD", "").strip()
        given = str(form.get("password", ""))
        # Counted on the server per address, so reloading the page does not reset it.
        who = f"admin:{self.router.session.client_ip}"
        if auth.too_many_tries(who):
            self.admin_error = self._t("Too many tries. Wait 15 minutes and try again.")
            return
        if expected and secrets.compare_digest(given.encode(), expected.encode()):
            auth.clear_tries(who)
            self._unlocked = True
            self.unlocked_view = True
            self.admin_error = ""
        else:
            auth.wrong_try(who)
            self.admin_error = self._t("Wrong password.")

    @rx.event
    def lock(self):
        self._unlocked = False
        self.unlocked_view = False

    @rx.var
    def rule_fields(self) -> list[RuleField]:
        return [RuleField(name, self._t(label), getattr(self.rules, name), low, high)
                for name, (label, low, high) in scoring.LIMITS.items()]

    @rx.event
    def save_rules(self, form: dict):
        if not self._unlocked:
            return rx.toast.error(self._t("Unlock the admin page first."))
        values = dataclasses.asdict(self.rules)
        for name in scoring.LIMITS:
            try:
                values[name] = int(form.get(name, values[name]))
            except (TypeError, ValueError):
                return rx.toast.error(self._t("Use whole numbers only."))
        values["leaderboard"] = form.get("leaderboard") in ("on", True, "true")
        self.rules = scoring.save(scoring.Rules(**values))
        self._save()
        return rx.toast.success(self._t("Rules saved. Everyone sees them on their next page load."))

    @rx.event
    def reset_rules(self):
        if not self._unlocked:
            return None
        self.rules = scoring.save(scoring.Rules())
        return rx.toast(self._t("Rules are back to the defaults."))
