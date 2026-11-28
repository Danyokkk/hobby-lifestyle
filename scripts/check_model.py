"""Find the highest reasoning settings your model accepts and save them to .env.

    python scripts/check_model.py

Reads OPENAI_API_KEY and MODEL from .env, sends a tiny request with each
setting from strongest to weakest, and writes the first one that works back
into .env. Prints only the result, never the key.
"""

from __future__ import annotations

import asyncio
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from project5.agents import llm  # noqa: E402  (loads .env)

ENV = pathlib.Path(__file__).resolve().parents[1] / ".env"
EFFORTS = ("max", "xhigh", "high", "medium", "")
MODES = ("pro", "")


async def works(api, model: str, effort: str, mode: str) -> bool:
    reasoning = {k: v for k, v in (("effort", effort), ("mode", mode)) if v}
    try:
        await api.responses.create(model=model, input="Reply with OK.", max_output_tokens=2000,
                                   **({"reasoning": reasoning} if reasoning else {}))
        return True
    except Exception as error:  # noqa: BLE001
        print(f"  {effort or '-'} / {mode or '-'}: {type(error).__name__}: {str(error)[:160]}")
        return False


def save(values: dict[str, str]) -> None:
    lines = ENV.read_text().splitlines() if ENV.exists() else []
    keys = set()
    out = []
    for line in lines:
        key = line.split("=", 1)[0].strip()
        if key in values:
            out.append(f"{key}={values[key]}")
            keys.add(key)
        else:
            out.append(line)
    out += [f"{k}={v}" for k, v in values.items() if k not in keys]
    ENV.write_text("\n".join(out) + "\n")
    ENV.chmod(0o600)  # the key file is readable by its owner only


async def main() -> int:
    s = llm.settings()
    if not s["api_key"]:
        print("No OPENAI_API_KEY in .env")
        return 1
    api = llm.client()
    print(f"Checking {s['model']} ...")
    for mode in MODES:
        for effort in EFFORTS:
            if await works(api, s["model"], effort, mode):
                print(f"Works: effort={effort or 'default'}, mode={mode or 'default'}")
                save({"OPENAI_REASONING_EFFORT": effort, "OPENAI_REASONING_MODE": mode})
                return 0
    print("No setting worked; check the key and the model name.")
    return 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
