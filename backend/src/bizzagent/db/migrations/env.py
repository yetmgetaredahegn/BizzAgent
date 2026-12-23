"""Alembic's entry point. The connection always comes from ``bizzagent.db.migrate``."""

from alembic import context

from bizzagent.db.models import Base

context.configure(
    connection=context.config.attributes["connection"],
    target_metadata=Base.metadata,
    render_as_batch=True,
)
with context.begin_transaction():
    context.run_migrations()
