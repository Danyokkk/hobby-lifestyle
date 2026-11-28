"""Turn on Google sign-in and the two-way Google Calendar sync, in one step.

    python scripts/set_google.py

Shows what to click in the Google Cloud console (about 5 minutes, once),
then asks for the client ID and the client secret. The secret is typed into
a hidden prompt, written only to .env (git-ignored, never copied into the
Docker image), and never printed. Restart the app afterwards.
"""

from __future__ import annotations

import getpass
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import check_model  # noqa: E402  (same folder)

ENV = check_model.ENV
EXAMPLE = ENV.with_name(".env.example")

STEPS = """
Google sign-in and Calendar: one-time setup in the Google Cloud console
-----------------------------------------------------------------------
1. Open https://console.cloud.google.com/projectcreate and create a project
   (any name, e.g. "Hobby Lifestyle").
2. Turn on the Calendar API:
   https://console.cloud.google.com/apis/library/calendar-json.googleapis.com -> Enable
3. Consent screen: https://console.cloud.google.com/auth/overview -> Get started.
   App name "Hobby Lifestyle", your email, Audience "External".
   Then Data access -> Add or remove scopes, tick:
     .../auth/calendar.app.created   and   .../auth/calendar.freebusy
   Then Audience -> Test users -> add the Google accounts that will sign in.
4. Client: https://console.cloud.google.com/auth/clients -> Create client,
   type "Web application". Under "Authorised redirect URIs" add:
     {redirects}
   Create, then copy the Client ID and the Client secret.
"""


def main() -> int:
    public = input("Public address of the app, if it has one (Enter to skip): ").strip().rstrip("/")
    redirects = [
        "http://localhost:3000/auth/google/callback   (reflex run --env prod --single-port)",
        "http://localhost:8000/auth/google/callback   (reflex run)",
        "http://localhost:8080/auth/google/callback   (Docker)",
    ]
    if public:
        redirects.insert(0, f"{public}/auth/google/callback")
    print(STEPS.format(redirects="\n     ".join(redirects)))

    client_id = input("Paste the Client ID and press Enter: ").strip()
    if not client_id:
        print("Nothing pasted; .env is unchanged.")
        return 1
    if not client_id.endswith(".apps.googleusercontent.com"):
        print("Note: Google client IDs end in '.apps.googleusercontent.com'. Saving it anyway.")
    secret = getpass.getpass("Paste the Client secret (hidden) and press Enter: ").strip()
    if not secret:
        print("No secret pasted; .env is unchanged.")
        return 1

    if not ENV.exists() and EXAMPLE.exists():
        ENV.write_text(EXAMPLE.read_text())
    values = {"GOOGLE_CLIENT_ID": client_id, "GOOGLE_CLIENT_SECRET": secret}
    if public:
        values["PUBLIC_URL"] = public
    check_model.save(values)
    print("Saved to .env. Restart the app: the sign-in page shows 'Continue with Google' and")
    print("Profile shows 'Connect Google Calendar'.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
