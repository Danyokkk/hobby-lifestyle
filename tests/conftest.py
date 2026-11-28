"""Every test gets its own empty data folder (database, calendar feeds)."""

import pytest


@pytest.fixture(autouse=True)
def fresh_data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
