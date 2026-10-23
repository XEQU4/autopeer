"""Private bookmarks; no posting content or comparison snapshots."""

import sqlalchemy as sa

from alembic import op

revision = "0006_saved_jobs"
down_revision = "0005_jobs"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "saved_jobs",
        sa.Column(
            "owner_user_id",
            sa.String(36),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column(
            "job_id", sa.String(80), sa.ForeignKey("jobs.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column("saved_at", sa.Integer(), nullable=False),
    )


def downgrade():
    op.drop_table("saved_jobs")
