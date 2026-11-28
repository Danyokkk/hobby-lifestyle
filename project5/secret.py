"""Encryption for the few secrets the database keeps (Google refresh tokens).

The key comes from APP_SECRET when it is set; otherwise one is made on the
first run and kept in DATA_DIR/secret.key (readable by this user only). A
copy of hobby.db alone is then not enough to reach anyone's calendar.
Fernet (from the cryptography package) is AES with an authentication tag.
"""

from __future__ import annotations

import base64
import hashlib
import os

from cryptography.fernet import Fernet, InvalidToken

from project5.rules import data_dir


def _key() -> bytes:
    configured = os.getenv("APP_SECRET", "").strip()
    if configured:
        return base64.urlsafe_b64encode(hashlib.sha256(configured.encode()).digest())
    path = data_dir() / "secret.key"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, "wb") as file:
            file.write(Fernet.generate_key())
    return path.read_bytes().strip()


def seal(text: str) -> str:
    return Fernet(_key()).encrypt(text.encode()).decode()


def unseal(token: str) -> str:
    """The original text, or "" when the key changed or the value was tampered with."""
    try:
        return Fernet(_key()).decrypt(token.encode()).decode()
    except (InvalidToken, ValueError):
        return ""
