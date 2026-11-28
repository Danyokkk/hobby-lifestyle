"""Start the production server from pages that are already built (the Docker image).

    reflex export --frontend-only --no-zip     # once, when the image is built
    python scripts/serve.py                      # every start

`reflex run --env prod --single-port` builds the pages again on every start,
which takes minutes and a lot of memory on a small server (and a free server
that sleeps when idle restarts often). This does the same single-port start
without the rebuild: the backend serves the built pages and the live events
on one port, PORT (default 8080).
"""

from __future__ import annotations

import os
import pathlib
import sys

from reflex.utils import exec as reflex_exec
from reflex_base import constants
from reflex_base.environment import environment

ROOT = pathlib.Path(__file__).resolve().parents[1]


def main() -> int:
    os.chdir(ROOT)
    if not (ROOT / ".web" / "build" / "client" / "index.html").exists():
        print("The pages are not built. Run: reflex export --frontend-only --no-zip", file=sys.stderr)
        return 1
    environment.REFLEX_ENV_MODE.set(constants.Env.PROD)
    port = int(os.getenv("PORT", "8080"))
    reflex_exec.run_backend_prod("0.0.0.0", port, constants.LogLevel.INFO, mount_frontend_compiled_app=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
