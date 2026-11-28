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
from project5.pages.scores import POINT_RULES, WHY
from project5.rules import LIMITS
from project5.state.assistant import CHAT_EXAMPLES
from project5.state.profile import ONBOARDING_STEPS

ROOT = pathlib.Path(__file__).resolve().parents[1] / "project5"

# Texts looked up at runtime from data rather than written as t("...").
DYNAMIC = [*HOBBIES, *LEVELS, *FITNESS_LEVELS, *DAYS_SHORT["en"], *ONBOARDING_STEPS,
           "Researcher", "Planner", "Checker", "Connector", "Basic", "Everything", "Today", "Tomorrow", "Yesterday",
           "All hobbies", "All levels", *EXAMPLES[:4], *CHAT_EXAMPLES, *FITNESS_HELP.values(),
           *(label for _, label, _, _ in TABS), *(text for _, title, body in TUTORIAL for text in (title, body)),
           *(text for _, name, what in ROLES for text in (name, what)),
           *(text for _, label, value in POINT_RULES for text in (label, value)),
           *(text for _, title, body in WHY for text in (title, body)),
           *(label for label, _, _ in LIMITS.values()),
           "morning", "afternoon", "evening", "night", "Done", "Keep your streak",
           *(text for p in PLANS for text in (p["pitch"], f"Choose {p['name']}", *p["features"]))]


def keys_in_code() -> set[str]:
    found = set()
    for path in ROOT.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            if not isinstance(node, ast.Call) or not node.args:
                continue
            name = node.func.attr if isinstance(node.func, ast.Attribute) else getattr(node.func, "id", "")
            arg = node.args[0]
            if name in ("t", "_t", "tr") and isinstance(arg, ast.Constant) and isinstance(arg.value, str):
                found.add(arg.value)
    return found


def ai_planner_texts() -> set[str]:
    """The Checker's problems ("template", {values}) and the reasons the AI planner stops."""
    found = set()
    tree = ast.parse((ROOT / "agents" / "ai_planner.py").read_text())
    for node in ast.walk(tree):
        if (isinstance(node, ast.Tuple) and len(node.elts) == 2 and isinstance(node.elts[1], ast.Dict)
                and isinstance(node.elts[0], ast.Constant) and isinstance(node.elts[0].value, str)):
            found.add(node.elts[0].value)
        if (isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Attribute)
                and node.targets[0].attr == "reason" and isinstance(node.value, ast.Constant)):
            found.add(node.value.value)
        if isinstance(node, ast.FunctionDef) and node.name == "readable_error":
            found |= {n.value.value for n in ast.walk(node)
                      if isinstance(n, ast.Return) and isinstance(n.value, ast.Constant)}
    return found


def habit_texts() -> set[str]:
    """The findings the habit tracker writes ("template", {values})."""
    found = set()
    for node in ast.walk(ast.parse((ROOT / "agents" / "habits.py").read_text())):
        if (isinstance(node, ast.Tuple) and len(node.elts) == 2 and isinstance(node.elts[1], ast.Dict)
                and isinstance(node.elts[0], ast.Constant) and isinstance(node.elts[0].value, str)):
            found.add(node.elts[0].value)
    return found


def test_habit_texts_have_russian():
    texts = habit_texts()
    assert len(texts) >= 6
    missing = sorted(k for k in texts if k not in RU)
    assert not missing, "Add to UI_RU in project5/i18n.py:\n" + "\n".join(missing)


def test_ai_planner_texts_have_russian():
    texts = ai_planner_texts()
    assert len(texts) > 20
    missing = sorted(k for k in texts if k not in RU)
    assert not missing, "Add to UI_RU in project5/i18n.py:\n" + "\n".join(missing)


def test_every_text_has_russian():
    missing = sorted(k for k in keys_in_code() | set(DYNAMIC) if k not in RU)
    assert not missing, "Add to UI_RU in project5/i18n.py:\n" + "\n".join(missing)


def test_placeholders_match():
    for en, ru in RU.items():
        assert sorted(part.split("}")[0] for part in en.split("{")[1:]) == \
            sorted(part.split("}")[0] for part in ru.split("{")[1:]), en


def strings(node) -> set[str]:
    return {n.value for n in ast.walk(node) if isinstance(n, ast.Constant) and isinstance(n.value, str)}


def account_and_helper_texts() -> set[str]:
    """Texts shown through _t(variable): sign-up problems, plan health issues, research reasons."""
    found = set()
    for node in ast.walk(ast.parse((ROOT / "auth.py").read_text())):
        if isinstance(node, ast.FunctionDef) and node.name.endswith("_problem"):
            found |= {s for r in ast.walk(node) if isinstance(r, ast.Return) for s in strings(r) if s}
    for node in ast.walk(ast.parse((ROOT / "state" / "auth.py").read_text())):
        if isinstance(node, ast.Assign) and getattr(node.targets[0], "id", "") == "problem":
            found |= strings(node.value)
    for node in ast.walk(ast.parse((ROOT / "agents" / "health.py").read_text())):
        if isinstance(node, ast.Call) and getattr(node.func, "id", "") == "Issue":
            found |= {node.args[2].value, node.args[4].value}
    for node in ast.walk(ast.parse((ROOT / "agents" / "web_research.py").read_text())):
        if isinstance(node, ast.keyword) and node.arg == "reason":
            found |= {s for s in strings(node.value) if s}
    return found


def test_account_health_and_research_texts_have_russian():
    texts = account_and_helper_texts()
    assert len(texts) >= 25
    missing = sorted(k for k in texts if k not in RU)
    assert not missing, "Add to UI_RU in project5/i18n.py:\n" + "\n".join(missing)
