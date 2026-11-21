"""Save your OpenAI key into .env and check it works, in one step.

    python scripts/set_key.py

The key is typed into a hidden prompt (nothing shows on screen), written
only to .env (git-ignored, never copied into the Docker image), and never
printed. Then scripts/check_model.py finds the strongest settings your key
and model accept and saves those too.
"""

from __future__ import annotations

import asyncio
import getpass
import os
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import check_model  # noqa: E402  (same folder)

ENV = check_model.ENV
EXAMPLE = ENV.with_name(".env.example")


def main() -> int:
    if not ENV.exists() and EXAMPLE.exists():
        ENV.write_text(EXAMPLE.read_text())
    key = getpass.getpass("Paste your OpenAI key (hidden) and press Enter: ").strip()
    if not key:
        print("Nothing pasted; .env is unchanged.")
        return 1
    if not key.startswith("sk-"):
        print("Note: OpenAI keys usually start with 'sk-'. Saving it anyway.")
    check_model.save({"OPENAI_API_KEY": key})
    os.environ["OPENAI_API_KEY"] = key  # so the check below uses it straight away
    print(f"Saved to .env (ends in ...{key[-4:]}).")
    return asyncio.run(check_model.main())


if __name__ == "__main__":
    raise SystemExit(main())
