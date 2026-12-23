"""Write a revision from the difference between ``models.py`` and the last one.

    uv run python -m bizzagent.db.new_migration "add a phone to leads"

Read the file it writes before you commit it.
"""

import sys

from alembic import command
from sqlalchemy import create_engine

from bizzagent.db.migrate import MIGRATIONS, config


def main() -> None:
    with create_engine("sqlite://").connect() as connection:
        settings = config(connection)
        command.upgrade(settings, "head")
        number = len(list((MIGRATIONS / "versions").glob("0*.py"))) + 1
        command.revision(settings, sys.argv[1], autogenerate=True, rev_id=f"{number:04}")


if __name__ == "__main__":
    main()
