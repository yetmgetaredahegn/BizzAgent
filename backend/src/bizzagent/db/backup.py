"""Copy the live database to a file: ``python -m bizzagent.db.backup FILE``.

Uses SQLite's own backup, so the copy is complete while the server is running.
Copying the database file by hand can miss changes still in the write-ahead log.
"""

import os
import sqlite3
import sys
from contextlib import closing
from pathlib import Path

from sqlalchemy.engine import make_url

from bizzagent.config import settings


def backup(target: Path) -> None:
    url = make_url(settings.database_url)
    if url.get_backend_name() != "sqlite" or not url.database:
        raise SystemExit("This command copies SQLite databases only.")
    source = Path(url.database).resolve()
    if not source.exists():
        raise SystemExit(f"No database at {source}")
    # Fails if the file exists, so an older backup is never overwritten. It holds
    # personal data, so only its owner may read it.
    os.close(os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600))
    try:
        with (
            closing(sqlite3.connect(f"{source.as_uri()}?mode=ro", uri=True)) as live,
            closing(sqlite3.connect(target)) as copy,
        ):
            live.backup(copy)
            copy.execute("PRAGMA journal_mode=DELETE")
            if copy.execute("PRAGMA integrity_check").fetchone() != ("ok",):
                raise SystemExit("The copy is damaged.")
    except BaseException:
        target.unlink(missing_ok=True)
        raise


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: python -m bizzagent.db.backup FILE")
    backup(Path(sys.argv[1]))
