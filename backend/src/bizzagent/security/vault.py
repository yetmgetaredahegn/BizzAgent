"""Envelope encryption for the model keys people save (ADR-0035 §4).

Each secret gets its own data key; the master key only wraps data keys. The
workspace id is authenticated, so a sealed key copied to another workspace
does not open.
"""

import base64
import json
import os
from binascii import Error as Base64Error

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from bizzagent.config import settings
from bizzagent.errors import DomainError


def _b64(data: bytes) -> str:
    return base64.b64encode(data).decode()


def _master_key() -> bytes:
    if settings.vault_master_key is not None:
        try:
            key = base64.b64decode(settings.vault_master_key.get_secret_value(), validate=True)
        except Base64Error:
            key = b""
        if len(key) != 32:
            raise DomainError("vault_unavailable", 503)
        return key
    if settings.env == "prod":
        raise DomainError("vault_unavailable", 503)
    path = settings.var_dir / "master.key"
    settings.var_dir.mkdir(parents=True, exist_ok=True)
    try:
        # Exclusive create: two first requests cannot each write a different key.
        handle = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        key = path.read_bytes()
        if len(key) != 32:
            raise DomainError("vault_unavailable", 503) from None
        return key
    key = os.urandom(32)
    with os.fdopen(handle, "wb") as file:
        file.write(key)
    return key


def _encrypt(key: bytes, data: bytes, context: bytes) -> bytes:
    nonce = os.urandom(12)
    return nonce + AESGCM(key).encrypt(nonce, data, context)


def _decrypt(key: bytes, sealed: bytes, context: bytes) -> bytes:
    return AESGCM(key).decrypt(sealed[:12], sealed[12:], context)


def seal(secret: str, workspace_id: str) -> str:
    data_key = AESGCM.generate_key(bit_length=256)
    context = workspace_id.encode()
    return json.dumps(
        {
            "v": 1,
            "key": _b64(_encrypt(_master_key(), data_key, context)),
            "data": _b64(_encrypt(data_key, secret.encode(), context)),
        }
    )


def unseal(sealed: str, workspace_id: str) -> str:
    parts = json.loads(sealed)
    context = workspace_id.encode()
    try:
        data_key = _decrypt(_master_key(), base64.b64decode(parts["key"]), context)
        return _decrypt(data_key, base64.b64decode(parts["data"]), context).decode()
    except InvalidTag:
        raise DomainError("vault_unavailable", 503) from None
