"""A page change sends only what changed.

Reflex hands the browser's stored values (sign-in cookie, language, tour, invite)
back to the server on every page change. Setting one to the value it already has
must not count as a change, or every text on screen is sent to the browser again.
"""

from reflex.state import State

from project5.state.app import BROWSER_KEPT, AppState


def app_state() -> AppState:
    app = State(_reflex_internal_init=True).substates[AppState.get_name()]
    for name in BROWSER_KEPT:
        getattr(app, name)  # read once, as a running app has
    app._clean()
    return app


def test_unchanged_browser_values_change_nothing():
    app = app_state()
    app.lang, app.session_token, app.tutorial_seen, app.invite = "en", "", "", ""
    assert not app.dirty_vars


def test_a_new_language_still_updates_the_screen():
    app = app_state()
    app.lang = "ru"
    assert {"lang", "texts"} <= app.dirty_vars


def test_other_vars_are_always_sent_when_set():
    app = app_state()
    app.sessions = list(app.sessions)  # the way the app sends a list it changed in place
    assert "sessions" in app.dirty_vars
