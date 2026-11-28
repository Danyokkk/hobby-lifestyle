"""Sign in: log in, create an account, Google, or try the demo."""

from __future__ import annotations

import reflex as rx

from project5.components.icons import icon
from project5.components.ui import button, error_text, field, language_switch, segmented, t
from project5.state import AuthState

FEATURES = (
    ("CalendarDots", "A weekly plan that fits only your free time"),
    ("Fire", "A daily streak with weekly streak freezes"),
    ("Sparkle", "An AI coach that learns when you really practise"),
)


def google_button():
    return rx.cond(
        AuthState.google_on,
        rx.fragment(
            rx.el.div(rx.el.span(t("or")), class_name="auth-or"),
            # A normal link: Google sign-in leaves the app and comes back to /login.
            rx.el.a(icon("GoogleLogo", 18, "bold"), t("Continue with Google"), href=AuthState.google_href,
                    class_name="btn btn-block"),
            rx.el.p(t("Google sign-in also connects Google Calendar, so your sessions sync both ways."),
                    class_name="tiny muted", style={"text-align": "center"}),
        ),
    )


def login_form():
    return rx.el.form(
        rx.cond(
            AuthState.mode == "signup",
            field(t("Name"), rx.el.input(name="name", auto_complete="given-name", required=True, max_length=28,
                                         class_name="input", id="auth-name"), html_for="auth-name"),
        ),
        field(t("Email"), rx.el.input(name="email", type="email", auto_complete="email", required=True,
                                      class_name="input", id="auth-email"), html_for="auth-email"),
        field(
            t("Password"),
            rx.el.input(name="password", type="password", required=True, class_name="input", id="auth-password",
                        auto_complete=rx.cond(AuthState.mode == "signup", "new-password", "current-password")),
            hint=rx.cond(AuthState.mode == "signup", t("At least 8 characters, letters and numbers."), ""),
            html_for="auth-password",
        ),
        error_text(AuthState.auth_error),
        button(rx.cond(AuthState.mode == "signup", t("Create account"), t("Log in")), variant="primary",
               size="block", type="submit"),
        on_submit=AuthState.submit,
        reset_on_submit=False,
        class_name="stack",
        style={"gap": "14px"},
        key=AuthState.mode,
    )


def login_page() -> rx.Component:
    return rx.el.main(
        rx.el.section(
            rx.el.div(rx.el.span(icon("Target", 18, "bold"), class_name="brand-mark"), "Hobby Lifestyle",
                      class_name="brand"),
            rx.el.h1(t("Learn a new hobby in the time you actually have.")),
            rx.el.ul(
                *[rx.el.li(icon(name, 20), t(text)) for name, text in FEATURES],
                class_name="auth-features",
            ),
            class_name="auth-intro",
        ),
        rx.el.section(
            segmented([("login", t("Log in")), ("signup", t("Sign up"))], AuthState.mode, AuthState.set_mode,
                      t("Log in or sign up")),
            login_form(),
            google_button(),
            rx.el.div(rx.el.span(t("or")), class_name="auth-or"),
            button(t("Try the demo"), icon_name="Play", size="block", on_click=AuthState.try_demo),
            rx.el.p(t("The demo is a private copy with sample progress. Nothing to sign up for."),
                    class_name="tiny muted", style={"text-align": "center"}),
            language_switch(),
            class_name="auth-card stack-lg",
        ),
        class_name="auth-page",
    )
