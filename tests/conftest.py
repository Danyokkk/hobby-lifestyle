"""Every test gets its own empty data folder and an empty database.

The tests never use DATABASE_URL from .env (that is the real database). They
run on SQLite, or on Postgres when TEST_DATABASE_URL points at a throwaway
database, which is emptied before every test (CI does this too).
"""

import os

import pytest

from project5 import store

TABLES = ("avatars", "research", "meta", "invites", "friends", "google", "oauth_states", "handoffs", "sessions",
          "users")


@pytest.fixture(autouse=True)
def fresh_data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    test_url = os.getenv("TEST_DATABASE_URL", "").strip()
    if test_url:
        monkeypatch.setenv("DATABASE_URL", test_url)
        with store.connect() as db:
            for table in TABLES:
                db.execute(f"DELETE FROM {table}")
    else:
        monkeypatch.delenv("DATABASE_URL", raising=False)
    yield


def pytest_sessionfinish(session, exitstatus):
    store.reset_pool()
