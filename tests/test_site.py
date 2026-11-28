"""The public pages the app serves (home, privacy, terms) match their sources in site/."""

import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("build_site", ROOT / "scripts" / "build_site.py")
build_site = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build_site)


def test_public_pages_are_up_to_date():
    # Fails after editing site/ without running: python scripts/build_site.py
    assert build_site.stale() == []


def test_public_pages_have_no_placeholders_and_link_the_policy():
    about = (ROOT / "assets" / "about" / "index.html").read_text(encoding="utf-8")
    for name in ("about", "privacy", "terms"):
        assert "__" not in (ROOT / "assets" / name / "index.html").read_text(encoding="utf-8"), name
    assert 'href="/privacy"' in about and 'href="/terms"' in about
    assert 'src="img/' not in about and 'href="doc.css"' not in about
