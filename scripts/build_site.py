"""Builds the public pages (home, privacy policy, terms) into assets/.

The live app serves everything in assets/ from its own address, so after this runs
https://hobby-lifestyle.onrender.com/about, /privacy and /terms open without signing in.
Google's OAuth consent screen wants exactly that: a home page and policy pages on the
same verified domain as the app.

The sources are in site/ (the same files GitHub Pages publishes). The output is
committed, so the Docker image needs nothing extra; a test fails when it is out of date.

    python scripts/build_site.py            # rewrite the files in assets/
    python scripts/build_site.py --check    # exit 1 if they are out of date
"""

from __future__ import annotations

import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP_URL = "https://hobby-lifestyle.onrender.com"
REPO_URL = "https://github.com/Danyokkk/hobby-lifestyle"

# source in site/ : file in assets/. A folder with an index.html is what makes /about work.
PAGES = ("index.html:about/index.html", "privacy.html:privacy/index.html", "terms.html:terms/index.html",
         "doc.css:doc.css")
# The pages in site/ link to each other with relative paths (right for GitHub Pages);
# here every link becomes absolute, so it works with or without a trailing slash.
LINKS = (
    ('href="about.html"', 'href="/about"'),
    ('href="privacy.html"', 'href="/privacy"'),
    ('href="terms.html"', 'href="/terms"'),
    ('href="doc.css"', 'href="/doc.css"'),
    ('href="img/', 'href="/img/'),
    ('src="img/', 'src="/img/'),
)
# Pictures the pages show: app screenshots and the icons.
IMAGES = (
    "docs/screenshots/login-dark.jpg",
    "docs/screenshots/today-dark.jpg",
    "docs/screenshots/plan-light.jpg",
    "assets/icon-192.png",
    "assets/icon-512.png",
    "assets/apple-touch-icon.png",
    "assets/favicon.ico",
)


def build(out: Path, app_url: str = APP_URL, repo_url: str = REPO_URL) -> list[Path]:
    """Writes the pages and pictures under `out`; returns the files written."""
    written: list[Path] = []
    (out / "img").mkdir(parents=True, exist_ok=True)
    for pair in PAGES:
        source, target = pair.split(":")
        text = (ROOT / "site" / source).read_text(encoding="utf-8")
        text = (text.replace("__APP_URL__", app_url.rstrip("/")).replace("__APP_LABEL__", "Open the app")
                    .replace("__REPO_URL__", repo_url))
        for old, new in LINKS:
            text = text.replace(old, new)
        # Link previews need a full address for the picture.
        text = text.replace('content="img/', f'content="{app_url.rstrip("/")}/img/')
        (out / target).parent.mkdir(parents=True, exist_ok=True)
        (out / target).write_text(text, encoding="utf-8")
        written.append(out / target)
    for name in IMAGES:
        target = out / "img" / Path(name).name
        shutil.copyfile(ROOT / name, target)
        written.append(target)
    return written


def stale(out: Path = ROOT / "assets") -> list[str]:
    """Files in `out` that differ from a fresh build."""
    import tempfile

    with tempfile.TemporaryDirectory() as tmp:
        fresh = Path(tmp)
        files = build(fresh)
        return [str(f.relative_to(fresh)) for f in files
                if not (out / f.relative_to(fresh)).exists()
                or (out / f.relative_to(fresh)).read_bytes() != f.read_bytes()]


def main() -> int:
    if "--check" in sys.argv[1:]:
        old = stale()
        if old:
            print("Out of date (run python scripts/build_site.py):", *old, sep="\n  ")
            return 1
        print("Public pages are up to date.")
        return 0
    for f in build(ROOT / "assets"):
        print("wrote", f.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
