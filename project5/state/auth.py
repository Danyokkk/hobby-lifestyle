"""AuthState: sign up, log in, the demo account and finishing Google sign-in."""

from __future__ import annotations

import datetime as dt

import reflex as rx

from project5 import auth, seed, store
from project5.state.app import AppState, backend_url


class AuthState(AppState):
    mode: str = "login"  # "login" | "signup"
    auth_error: str = ""
    google_href: str = "/auth/google"  # the server route that starts Google sign-in

    @rx.event
    def start_login(self):
        """/login: finish a Google sign-in, or go home when already signed in."""
        self.google_on = auth.google_enabled()
        self.google_href = f"{backend_url()}/auth/google"
        self.auth_error = ""
        params = self.router.url.query_parameters
        if params.get("code"):
            user_id = store.take_handoff(str(params["code"]))
            if user_id:
                return self._begin(user_id, "/")
            self.auth_error = self._t("That sign-in link expired. Please try again.")
        elif params.get("error"):
            self.auth_error = self._t("Google sign-in did not finish. Please try again.")
        elif store.session_user(self.session_token):
            return rx.redirect("/")
        return None

    @rx.event
    def set_mode(self, mode: str | list[str]):
        self.mode = mode if isinstance(mode, str) else mode[0]
        self.auth_error = ""

    def _begin(self, user_id: str, page: str):
        """A fresh state signed into the account."""
        self._clear()
        self.session_token = store.start_session(user_id)
        return rx.redirect(page)

    @rx.event
    def submit(self, form: dict):
        return self._sign_up(form) if self.mode == "signup" else self._log_in(form)

    def _sign_up(self, form: dict):
        name = str(form.get("name", "")).strip()
        email = auth.clean_email(str(form.get("email", "")))
        password = str(form.get("password", ""))
        problem = auth.name_problem(name) or auth.email_problem(email) or auth.password_problem(password)
        if not problem and store.user_by_email(email):
            problem = "An account with this email already exists. Log in instead."
        if problem:
            self.auth_error = self._t(problem)
            return None
        user = store.create_user(name, email, auth.hash_password(password))
        return self._begin(user.id, "/onboarding")

    def _log_in(self, form: dict):
        email = auth.clean_email(str(form.get("email", "")))
        password = str(form.get("password", ""))
        if auth.too_many_tries(email):
            self.auth_error = self._t("Too many tries. Wait 15 minutes and try again.")
            return None
        user = store.user_by_email(email)
        if user is not None and not user.password:
            self.auth_error = self._t("This account uses Google sign-in.")
            return None
        if user is None or not auth.check_password(password, user.password):
            auth.wrong_try(email)
            self.auth_error = self._t("Email or password is wrong.")
            return None
        auth.clear_tries(email)
        return self._begin(user.id, "/")

    @rx.event
    def try_demo(self):
        """A private copy of the demo account, removed after a week."""
        store.remove_old_demos()
        user = store.create_user(seed.ME, is_demo=True, data=seed.demo_account(dt.date.today()))
        return self._begin(user.id, "/")

    @rx.event
    def keep_demo(self, form: dict):
        """Turns the demo into a real account (email and password), keeping its progress."""
        email = auth.clean_email(str(form.get("email", "")))
        password = str(form.get("password", ""))
        problem = auth.email_problem(email) or auth.password_problem(password)
        if not problem and store.user_by_email(email):
            problem = "An account with this email already exists. Log in instead."
        if problem:
            self.auth_error = self._t(problem)
            return None
        store.claim_demo(self._user_id, email, auth.hash_password(password))
        self.account_email, self.is_demo, self.auth_error, self.account_open = email, False, "", False
        return rx.toast.success(self._t("Saved. This is now your account."))
