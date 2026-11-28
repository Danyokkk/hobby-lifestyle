"""One module per screen. Each exposes a function that returns the page."""

from project5.pages.admin import admin_page
from project5.pages.community import community_page
from project5.pages.goal import goal_page
from project5.pages.login import login_page
from project5.pages.plan import plan_page
from project5.pages.plans import plans_page
from project5.pages.profile import onboarding_page, profile_page
from project5.pages.scores import scores_page
from project5.pages.today import today_page

__all__ = [
    "admin_page",
    "community_page",
    "goal_page",
    "login_page",
    "onboarding_page",
    "plan_page",
    "plans_page",
    "profile_page",
    "scores_page",
    "today_page",
]
