"""Persist SQLite-allocated extraction chronology without rebuilding evidence tables."""

import sqlalchemy as sa

from alembic import op

revision = "0008_extraction_run_order"
down_revision = "0007_project_creation_requests"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "extraction_run_orders",
        sa.Column("creation_order", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "run_id",
            sa.String(36),
            sa.ForeignKey("extraction_runs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.UniqueConstraint("run_id", name="uq_extraction_run_order"),
        sqlite_autoincrement=True,
    )
    # Exact chronology of old timestamp ties is unknown. Preserve the previous
    # descending (created_at, id) read order instead of inventing historical order.
    op.execute(
        "INSERT INTO extraction_run_orders (run_id) "
        "SELECT id FROM extraction_runs ORDER BY created_at ASC, id ASC"
    )
    op.drop_index("ix_run_project_created", table_name="extraction_runs")
    op.create_index(
        "ix_run_project_owner_status",
        "extraction_runs",
        ["project_id", "owner_user_id", "status"],
    )


def downgrade():
    op.drop_index("ix_run_project_owner_status", table_name="extraction_runs")
    op.create_index("ix_run_project_created", "extraction_runs", ["project_id", "created_at", "id"])
    op.drop_table("extraction_run_orders")
