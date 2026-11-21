"""Hobby Lifestyle: entry point.

Reflex imports this module (app_name = "project5" in rxconfig.py), finds the
`app` object below and serves every page added to it.
"""

from __future__ import annotations

import reflex as rx
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import PlainTextResponse, Response
from starlette.routing import Route

from project5 import pages
from project5.agents.calendar import read_feed
from project5.state import AdminState, AppState, GoalState, PlanState, ProfileState, ScoresState

DESCRIPTION = (
    "Hobby planner app: learn a new hobby with a skill goal planner that builds "
    "a weekly practice schedule around your free time. Reminders, scores and people at your level."
)

# Tags added to <head> on every page: install as an app (PWA), colours for
# the phone's status bar, icons, fonts.
HEAD = [
    rx.el.meta(name="viewport", content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"),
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
                    headers={"Cache-Control": "no-cache", "Content-Disposition": 'inline; filename="hobby-lifestyle.ics"'})


api = Starlette(routes=[Route("/calendar/{token}.ics", calendar_feed)])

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

for route, page, title, extra in ROUTES:
    app.add_page(
        page,
        route=route,
        title=title,
        description=DESCRIPTION,
        image="/icon-512.png",
        on_load=[AppState.load, PlanState.close_session, *extra],  # a page change closes the session sheet
    )
