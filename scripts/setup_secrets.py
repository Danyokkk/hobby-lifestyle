"""Enter every secret the app uses, in one go, into .env.

    python scripts/setup_secrets.py

Each value is typed into a hidden prompt (nothing shows on screen) and only
written to .env (git-ignored, never copied into the Docker image, readable by
you only). Values are never printed. Press Enter to keep what is there.
At the end the database connection is tested, the tables are created, and the
values Render needs can be copied to the clipboard one at a time.
"""

from __future__ import annotations

import getpass
import os
import pathlib
import secrets
import shutil
import subprocess
import sys
from urllib.parse import quote, unquote

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "scripts"))

import check_model  # noqa: E402  (same folder)

ENV = check_model.ENV
EXAMPLE = ENV.with_name(".env.example")
WHERE = "In Supabase: Connect (top bar) -> Connection string -> Session pooler -> URI."


def current() -> dict[str, str]:
    values = {}
    if ENV.exists():
        for line in ENV.read_text().splitlines():
            if "=" in line and not line.lstrip().startswith("#"):
                key, value = line.split("=", 1)
                values[key.strip()] = value.strip()
    return values


def clean_database_url(value: str) -> tuple[str, str]:
    """(address, problem). Fixes paste slips; problem is "" when it looks right."""
    url = value.strip()
    if url.startswith("DATABASE_URL="):
        url = url.removeprefix("DATABASE_URL=").strip()
    url = url.strip("'\"").strip()
    if url.startswith("https://") or url.startswith("http://"):
        return "", "That is a web link, not the database address. " + WHERE
    if not url.startswith(("postgres://", "postgresql://")):
        return "", "The address must start with postgresql://. " + WHERE
    if "[YOUR-PASSWORD]" in url or "YOUR-PASSWORD" in url:
        return "", "Replace [YOUR-PASSWORD] (brackets too) with your database password."
    scheme, rest = url.split("://", 1)
    if "@" not in rest:
        return "", "The address has no user and password in it. " + WHERE
    userinfo, host = rest.rsplit("@", 1)  # the host part never contains @
    hostname = host.split("/", 1)[0].split(":", 1)[0]
    if hostname.startswith("db.") and hostname.endswith(".supabase.co"):
        return "", ("That is the Direct connection (db....supabase.co). It only works over IPv6, which Render "
                    "does not have. Pick 'Session pooler' instead (its address ends in pooler.supabase.com). "
                    + WHERE)
    if ":" not in userinfo:
        return "", "The address has no password in it. Replace [YOUR-PASSWORD] with your database password."
    user, password = userinfo.split(":", 1)
    if unquote(password) == password and quote(password, safe="") != password:
        # Characters like @ # / ? : in a password break the address unless they are encoded.
        print("  Note: your password has special characters; they were encoded so the address works.")
        password = quote(password, safe="")
    return f"{scheme}://{user}:{password}@{host}", ""


REGIONS = ("eu-central-1", "eu-west-1", "eu-west-2", "eu-west-3", "eu-central-2", "eu-north-1",
           "us-east-1", "us-east-2", "us-west-1", "us-west-2", "ca-central-1", "sa-east-1",
           "ap-south-1", "ap-southeast-1", "ap-southeast-2", "ap-northeast-1", "ap-northeast-2")


def direct_parts(value: str) -> tuple[str, str, str, str] | None:
    """(user, password, project ref, database) of a Supabase Direct address, else None."""
    url = value.strip().removeprefix("DATABASE_URL=").strip().strip("'\"").strip()
    if not url.startswith(("postgres://", "postgresql://")) or "@" not in url:
        return None
    userinfo, host = url.split("://", 1)[1].rsplit("@", 1)
    hostname = host.split("/", 1)[0].split(":", 1)[0]
    if not (hostname.startswith("db.") and hostname.endswith(".supabase.co")) or ":" not in userinfo:
        return None
    user, password = userinfo.split(":", 1)
    if unquote(password) == password:
        password = quote(password, safe="")
    database = host.split("/", 1)[1].split("?", 1)[0] if "/" in host else "postgres"
    return user, password, hostname[3:-len(".supabase.co")], database or "postgres"


def find_pooler(direct: str) -> str:
    """Asks every Supabase region at once which one hosts this project's Session pooler.
    Returns the working address, or "" if none accepts the login."""
    from concurrent.futures import ThreadPoolExecutor, as_completed

    import psycopg

    parts = direct_parts(direct)
    if not parts:
        return ""
    user, password, ref, database = parts
    candidates = [(region, f"postgresql://{user}.{ref}:{password}@{cluster}-{region}.pooler.supabase.com"
                           f":5432/{database}") for region in REGIONS for cluster in ("aws-0", "aws-1")]

    def attempt(url: str) -> str:
        try:
            with psycopg.connect(url, connect_timeout=8, prepare_threshold=None) as conn:
                conn.execute("SELECT 1")
            return "ok"
        except Exception as error:  # noqa: BLE001  (wrong region: the project is not there)
            return "password" if "password authentication failed" in str(error).lower() else "no"

    print("  Looking for your project's Session pooler (up to 20 seconds)...")
    wrong_password = False
    with ThreadPoolExecutor(max_workers=len(candidates)) as pool:
        jobs = {pool.submit(attempt, url): (region, url) for region, url in candidates}
        for job in as_completed(jobs):
            result = job.result()
            if result == "ok":
                region, url = jobs[job]
                print(f"  Found it: Session pooler in {region}. Saved that address instead.")
                for other in jobs:
                    other.cancel()
                return url
            wrong_password = wrong_password or result == "password"
    if wrong_password:
        print("  Found the project, but the password is wrong. Reset it in Supabase -> Project Settings ->")
        print("  Database, then run this again.")
    else:
        print("  Could not find it automatically. Copy the Session pooler URI by hand. " + WHERE)
    return ""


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


def ask_database(have: dict[str, str]) -> str | None:
    old = have.get("DATABASE_URL", "")
    state = "not set"
    if old:
        state = "set and looks right" if not clean_database_url(old)[1] else "set, but NOT a usable address"
    print("\n1. Supabase database. " + WHERE)
    print("   Replace [YOUR-PASSWORD] with your database password, then paste the whole address.")
    print(f"  DATABASE_URL is {state}. Paste a new value, or press Enter to keep it.")
    for _ in range(3):
        value = getpass.getpass("  DATABASE_URL (hidden): ").strip()
        if not value:
            return None
        if direct_parts(value):
            pooler = find_pooler(value)
            if pooler:
                return pooler
            continue
        url, problem = clean_database_url(value)
        if not problem:
            print("  Looks right. Saved.")
            return url
        print("  " + problem + " Try again, or press Enter to skip.")
    return None


def test_database(url: str) -> bool:
    os.environ["DATABASE_URL"] = url
    from project5 import store

    try:
        with store.connect() as db:
            users = db.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        print(f"\nDatabase: connected to Supabase, tables ready ({users} accounts).")
        return True
    except Exception as error:  # noqa: BLE001  (say what is wrong, never print the address)
        text = str(error).lower()
        if "password authentication failed" in text:
            hint = "the password is wrong. Supabase -> Project Settings -> Database -> Reset database password."
        elif "tenant or user not found" in text:
            hint = "the user name is wrong. Copy the Session pooler URI again (its user looks like postgres.abcd...)."
        elif "could not translate host" in text or "nodename" in text or "name or service" in text:
            hint = "the server name is wrong. Copy the Session pooler URI again."
        elif "timeout" in text or "timed out" in text or "network is unreachable" in text:
            hint = "the server did not answer. Use the Session pooler address (the Direct one needs IPv6)."
        else:
            hint = f"{type(error).__name__}. Copy the Session pooler URI again and check the password."
        print(f"\nDatabase: could not connect: {hint}")
        return False
    finally:
        store.reset_pool()


def copy_for_render(values: dict[str, str], keys: tuple[str, ...] = ("DATABASE_URL", "APP_SECRET")) -> None:
    if not shutil.which("pbcopy"):
        return
    names = " and ".join(k for k in keys if values.get(k))
    if not names:
        return
    answer = input(f"\nCopy {names} for Render, one at a time (never shown)? [Y/n] ")
    if answer.strip().lower().startswith("n"):
        return
    print("Render -> hobby-lifestyle -> Environment -> Edit.")
    for key in keys:
        if not values.get(key):
            continue
        subprocess.run(["pbcopy"], input=values[key].encode(), check=True)
        input(f"  {key} is on the clipboard. Paste it into Render's {key} value, then press Enter here. ")
    subprocess.run(["pbcopy"], input=b"", check=True)  # do not leave a secret on the clipboard
    print("Clipboard cleared. In Render press 'Save, rebuild and deploy'.")


def google() -> int:
    """python scripts/setup_secrets.py --google: the Google keys, then copy them for Render."""
    have = current()
    print("Google sign-in for the live app.")
    print("In the Google Cloud console -> Clients -> your Web client, under 'Authorised redirect URIs' add:")
    print("  https://hobby.daan1k.xyz/auth/google/callback")
    print("(and, if you still use the Render address, https://hobby-lifestyle.onrender.com/auth/google/callback)")
    print("and Save. Then copy the Client ID and Client secret from the same page.")
    new: dict[str, str] = {}
    for key, prompt, check in (
        ("GOOGLE_CLIENT_ID", "Client ID (ends in .apps.googleusercontent.com).",
         lambda v: v.endswith(".apps.googleusercontent.com")),
        ("GOOGLE_CLIENT_SECRET", "Client secret.", lambda v: len(v) > 10),
    ):
        value = ask(key, prompt, have, check=check)
        if value:
            new[key] = value
    if new:
        check_model.save(new)
        print(f"\nSaved {len(new)} value(s) to .env.")
    final = {**have, **new}
    if not (final.get("GOOGLE_CLIENT_ID") and final.get("GOOGLE_CLIENT_SECRET")):
        print("Both the Client ID and the Client secret are needed. Run this again when you have them.")
        return 1
    copy_for_render(final, ("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"))
    return 0


def main() -> int:
    if not ENV.exists() and EXAMPLE.exists():
        ENV.write_text(EXAMPLE.read_text())
    have = current()
    new: dict[str, str] = {}

    print("Hobby Lifestyle: secrets setup. Typing is hidden; nothing is printed back.")

    value = None
    if direct_parts(have.get("DATABASE_URL", "")):
        print("\nThe saved DATABASE_URL is Supabase's Direct address, which Render cannot reach (IPv6 only).")
        value = find_pooler(have["DATABASE_URL"])
    if not value:
        value = ask_database(have)
    if value:
        new["DATABASE_URL"] = value
    elif have.get("DATABASE_URL"):
        fixed, problem = clean_database_url(have["DATABASE_URL"])
        if not problem and fixed != have["DATABASE_URL"]:
            new["DATABASE_URL"] = fixed  # tidy an earlier paste (quotes, prefix, special characters)

    if not have.get("APP_SECRET"):
        new["APP_SECRET"] = secrets.token_urlsafe(32)
        print("\n2. APP_SECRET (encrypts stored Google tokens): made a new random one.")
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

    value = ask("PUBLIC_URL", "7. Public address of the app, only if it is not on Render (Render's own\n"
                "   address is used by itself). Leave empty otherwise.", have, hidden=False,
                check=lambda v: v.startswith(("https://", "http://")))
    if value:
        new["PUBLIC_URL"] = value.rstrip("/")

    if new:
        check_model.save(new)
        print(f"\nSaved {len(new)} value(s) to .env (readable by you only).")
    else:
        print("\nNothing changed.")

    final = {**have, **new}
    url = final.get("DATABASE_URL", "")
    if url and test_database(url):
        copy_for_render(final)
    elif not url:
        print("\nNo DATABASE_URL: the app uses a local file. Run this again to add Supabase.")
    print("\nDone. Restart the app to use the new values.")
    return 0


if __name__ == "__main__":
    raise SystemExit(google() if "--google" in sys.argv[1:] else main())
