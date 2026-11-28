"""Enter every secret the app uses, in one go, into .env.

    python scripts/setup_secrets.py

Each value is typed into a hidden prompt (nothing shows on screen) and only
written to .env (git-ignored, never copied into the Docker image, readable by
you only). Values are never printed. Press Enter to keep what is there.
At the end the database connection is tested and the tables are created.
"""

from __future__ import annotations

import getpass
import os
import pathlib
import secrets
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

import check_model  # noqa: E402  (same folder)

ENV = check_model.ENV
EXAMPLE = ENV.with_name(".env.example")


def current() -> dict[str, str]:
    values = {}
    if ENV.exists():
        for line in ENV.read_text().splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                key, value = line.split("=", 1)
                values[key.strip()] = value.strip()
    return values


def ask(key: str, prompt: str, have: dict[str, str], hidden: bool = True, check=None) -> str | None:
    state = "set" if have.get(key) else "not set"
    print(f"\n{prompt}\n  {key} is {state}. Paste a new value, or press Enter to keep it.")
    reader = getpass.getpass if hidden else input
    value = reader(f"  {key}: ").strip()
    if not value:
        return None
    if check and not check(value):
        print("  That does not look right; not saved.")
        return None
    print("  Saved.")
    return value


def test_database(url: str) -> None:
    os.environ["DATABASE_URL"] = url
    from project5 import store

    try:
        with store.connect() as db:
            users = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        print(f"\nDatabase: connected, tables ready ({users} accounts).")
    except Exception as error:  # noqa: BLE001  (show the kind of problem, never the address)
        print(f"\nDatabase: could not connect ({type(error).__name__}). Check the password in the address,")
        print("and that you copied the Session pooler address (it works from any network).")
    finally:
        store.reset_pool()


def main() -> int:
    if not ENV.exists() and EXAMPLE.exists():
        ENV.write_text(EXAMPLE.read_text())
    have = current()
    new: dict[str, str] = {}

    print("Hobby Lifestyle: secrets setup. Typing is hidden; nothing is printed back.")

    value = ask(
        "DATABASE_URL",
        "1. Supabase database. In Supabase: Connect (top bar) -> Connection string -> Session pooler -> URI.\n"
        "   Replace [YOUR-PASSWORD] with your database password, then paste the whole address.",
        have, check=lambda v: v.startswith(("postgres://", "postgresql://")),
    )
    if value:
        new["DATABASE_URL"] = value

    if not have.get("APP_SECRET"):
        new["APP_SECRET"] = secrets.token_urlsafe(32)
        print("\n2. APP_SECRET (encrypts stored Google tokens): made a new random one.")
        print("   When you host the app, copy it from .env into the host's settings, unchanged.")
    else:
        print("\n2. APP_SECRET is set; keeping it (changing it disconnects Google for everyone).")

    for key, prompt, check in (
        ("OPENAI_API_KEY", "3. OpenAI key (AI planner, research, assistant). Optional.", lambda v: len(v) > 20),
        ("GOOGLE_CLIENT_ID", "4. Google OAuth client ID (Google sign-in and Calendar). Optional.",
         lambda v: v.endswith(".apps.googleusercontent.com")),
        ("GOOGLE_CLIENT_SECRET", "5. Google OAuth client secret. Optional.", lambda v: len(v) > 10),
        ("ADMIN_PASSWORD", "6. Admin password for /admin (scoring rules). Optional.", lambda v: len(v) >= 8),
    ):
        value = ask(key, prompt, have, check=check)
        if value:
            new[key] = value

    value = ask("PUBLIC_URL", "7. Public address of the app once it is hosted (e.g. https://hobby.onrender.com).\n"
                "   Leave empty while it only runs on this computer.", have, hidden=False,
                check=lambda v: v.startswith(("https://", "http://")))
    if value:
        new["PUBLIC_URL"] = value.rstrip("/")

    if new:
        check_model.save(new)
        print(f"\nSaved {len(new)} value(s) to .env (readable by you only).")
    else:
        print("\nNothing changed.")

    url = new.get("DATABASE_URL") or have.get("DATABASE_URL", "")
    if url:
        test_database(url)
    print("\nDone. Restart the app to use the new values.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
