"""Password hashing with Argon2id (library defaults)."""

from functools import lru_cache

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

_hasher = PasswordHasher()


def hash_password(password: str) -> str:
    return _hasher.hash(password)


@lru_cache(maxsize=1)
def _decoy() -> str:
    return _hasher.hash("no account has this password")


def verify_password(stored: str | None, password: str) -> bool:
    """Always does the hashing work, so timing does not reveal which emails exist."""
    try:
        _hasher.verify(stored or _decoy(), password)
    except (VerificationError, InvalidHashError):
        return False
    return stored is not None
