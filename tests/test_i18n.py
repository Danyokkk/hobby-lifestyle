"""Every text the code asks to translate has a Russian version."""

import ast
import pathlib

from project5.agents.assistant import EXAMPLES
from project5.components.layout import TABS, TUTORIAL
from project5.i18n import DAYS_SHORT, RU
from project5.models import FITNESS_LEVELS, HOBBIES, LEVELS
from project5.pages.plan import ROLES
from project5.pages.plans import PLANS
from project5.pages.profile import FITNESS_HELP
from project5.pages.scores import POINT_RULES
from project5.state.assistant import CHAT_EXAMPLES
from project5.state.profile import ONBOARDING_STEPS

ROOT = pathlib.Path(__file__).resolve().parents[1] / "project5"

# Texts looked up at runtime from data rather than written as t("...").
DYNAMIC = [*HOBBIES, *LEVELS, *FITNESS_LEVELS, *DAYS_SHORT["en"], *ONBOARDING_STEPS,
           "Researcher", "Planner", "Connector", "Basic", "Everything", "Today", "Tomorrow", "Yesterday",
           "All hobbies", "All levels", *EXAMPLES[:4], *CHAT_EXAMPLES, *FITNESS_HELP.values(),
           *(label for _, label, _, _ in TABS), *(text for _, title, body in TUTORIAL for text in (title, body)),
           *(text for _, name, what in ROLES for text in (name, what)),
           *(text for _, label, value in POINT_RULES for text in (label, value)),
           *(text for p in PLANS for text in (p["pitch"], f"Choose {p['name']}", *p["features"]))]


def keys_in_code() -> set[str]:
    found = set()
    for path in ROOT.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if not isinstance(node, ast.Call) or not node.args:
                continue
            name = node.func.attr if isinstance(node.func, ast.Attribute) else getattr(node.func, "id", "")
            arg = node.args[0]
            if name in ("t", "_t") and isinstance(arg, ast.Constant) and isinstance(arg.value, str):
                found.add(arg.value)
    return found


def test_every_text_has_russian():
    missing = sorted(k for k in keys_in_code() | set(DYNAMIC) if k not in RU)
    assert not missing, "Add to UI_RU in project5/i18n.py:\n" + "\n".join(missing)


def test_placeholders_match():
    for en, ru in RU.items():
        assert sorted(part.split("}")[0] for part in en.split("{")[1:]) == \
            sorted(part.split("}")[0] for part in ru.split("{")[1:]), en
