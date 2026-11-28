"""Hobby Lifestyle: entry point.

Reflex imports this module (app_name = "project5" in rxconfig.py), finds the
`app` object below and serves every page added to it.
"""

from __future__ import annotations

import logging

import reflex as rx
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import PlainTextResponse, RedirectResponse, Response
from starlette.routing import Route

from project5 import auth, pages, store
from project5.agents.calendar import read_feed
from project5.state import AdminState, AppState, AuthState, GoalState, PlanState, ProfileState, ScoresState
from project5.state.community import seed_chat

log = logging.getLogger(__name__)

DESCRIPTION = (
    "Hobby planner app: learn a new hobby with a skill goal planner that builds "
    "a weekly practice schedule around your free time. Reminders, scores and people at your level."
)

# Tags added to <head> on every page: install as an app (PWA), colours for
# the phone's status bar, icons, fonts.
HEAD = [
    rx.el.meta(name="viewport",
               content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"),
    rx.el.meta(name="theme-color", content="#f2f2f4", media="(prefers-color-scheme: light)"),
    rx.el.meta(name="theme-color", content="#09090b", media="(prefers-color-scheme: dark)"),
    rx.el.meta(name="color-scheme", content="light dark"),
    rx.el.meta(name="apple-mobile-web-app-capable", content="yes"),
    rx.el.meta(name="mobile-web-app-capable", content="yes"),
    rx.el.meta(name="apple-mobile-web-app-status-bar-style", content="default"),
    rx.el.meta(name="apple-mobile-web-app-title", content="Hobby Lifestyle"),
    rx.el.link(rel="manifest", href="/manifest.json"),
    rx.el.link(rel="icon", href="/favicon.ico", sizes="32x32"),
    rx.el.link(rel="apple-touch-icon", href="/apple-touch-icon.png"),
    rx.el.link(rel="preconnect", href="https://fonts.googleapis.com"),
    rx.el.link(rel="preconnect", href="https://fonts.gstatic.com", cross_origin=""),
    rx.el.link(
        rel="stylesheet",
        href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500&family=Outfit:wght@400;500;600&display=swap",
    ),
    rx.el.script(src="/pwa.js", defer=True),
    rx.el.script(src="/streak.js", defer=True),
    # GSAP 3.15.1, downloaded into assets/vendor, then our animations.
    rx.el.script(src="/vendor/gsap.min.js", defer=True),
    rx.el.script(src="/motion.js", defer=True),
]

async def calendar_feed(request: Request) -> Response:
    """The live Hobby Lifestyle calendar that Google / Apple Calendar subscribe to."""
    ics = read_feed(request.path_params["token"])
    if ics is None:
        return PlainTextResponse("Not found", status_code=404)
    return Response(ics, media_type="text/calendar; charset=utf-8",
                    headers={"Cache-Control": "no-cache",
                             "Content-Disposition": 'inline; filename="hobby-lifestyle.ics"'})


def _base() -> str:
    """Where this server is reached (PUBLIC_URL, else Reflex's API address)."""
    return auth.public_url(rx.config.get_config().api_url)


async def google_login(request: Request) -> Response:
    """Step 1 of Google sign-in: off to Google's account picker."""
    if not auth.google_enabled():
        return PlainTextResponse("Google sign-in is not set up", status_code=404)
    return RedirectResponse(auth.google_start(_base()))


async def google_callback(request: Request) -> Response:
    """Step 2: Google sends the user back with a code; swap it for their profile."""
    base, params = _base(), request.query_params
    if not auth.google_enabled() or "code" not in params or not auth.take_state(params.get("state", "")):
        return RedirectResponse(f"{base}/login?error=google")
    try:
        info = await auth.google_profile(params["code"], base)
    except Exception as error:  # network, revoked consent, wrong client secret
        log.warning("Google sign-in error: %s", type(error).__name__)
        return RedirectResponse(f"{base}/login?error=google")
    sub, email = str(info.get("sub", "")), auth.clean_email(str(info.get("email", "")))
    verified = bool(info.get("email_verified")) and bool(email)
    user = store.user_by_google(sub)
    if user is None and verified:
        user = store.user_by_email(email)
        if user is not None:
            store.link_google(user.id, sub)  # same verified email: the same person
    if user is None:
        name = str(info.get("given_name") or info.get("name") or "Friend")[:28]
        user = store.create_user(name, email if verified else "", google_sub=sub)
    # The browser gets a one-time code, never the session itself, in the address.
    return RedirectResponse(f"{base}/login?code={store.new_handoff(user.id)}")


api = Starlette(routes=[
    Route("/calendar/{token}.ics", calendar_feed),
    Route("/auth/google", google_login),
    Route("/auth/google/callback", google_callback),
])

app = rx.App(
    api_transformer=api,
    stylesheets=["/styles.css"],
    head_components=HEAD,
    html_lang="en",
    toaster=rx.toast.provider(position="top-center", duration=2600, rich_colors=False),
)

# Every page runs AppState.load first, so data is there whichever URL opens first.
# (route, page function, browser title, extra load events)
ROUTES = [
    ("/", pages.today_page, "Today · Hobby Lifestyle, your hobby planner", []),
    ("/plan", pages.plan_page, "Training plan and weekly practice schedule · Hobby Lifestyle", []),
    ("/goal", pages.goal_page, "Skill goal planner: learn a new hobby · Hobby Lifestyle", [GoalState.start_form]),
    ("/community", pages.community_page, "Hobby chatrooms · Hobby Lifestyle", []),
    ("/scores", pages.scores_page, "Hobby tracker: scores and leaderboards · Hobby Lifestyle",
     [ScoresState.start_page]),
    ("/profile", pages.profile_page, "Profile and free time · Hobby Lifestyle", []),
    ("/onboarding", pages.onboarding_page, "Set up your week · Hobby Lifestyle", [ProfileState.start_onboarding]),
    ("/plans", pages.plans_page, "Plans: Basic and Everything · Hobby Lifestyle", []),
    ("/admin", pages.admin_page, "Admin: scoring rules · Hobby Lifestyle", [AdminState.start_page]),
]

app.add_page(pages.login_page, route="/login", title="Sign in · Hobby Lifestyle", description=DESCRIPTION,
             image="/icon-512.png", on_load=AuthState.start_login)

for route, page, title, extra in ROUTES:
    app.add_page(
        page,
        route=route,
        title=title,
        description=DESCRIPTION,
        image="/icon-512.png",
        on_load=[AppState.load, PlanState.close_session, *extra],  # a page change closes the session sheet
    )

# An empty database gets the sample conversations; old demo accounts go.
seed_chat()
store.remove_old_demos()
