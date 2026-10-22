"""Owner-scoped creation receipts survive project deletion without retaining its text."""

import sqlalchemy as sa

from alembic import op

revision = "0007_project_creation_requests"
down_revision = "0006_saved_jobs"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "project_creation_requests",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "owner_user_id",
            sa.String(36),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("request_id", sa.String(36), nullable=False),
        sa.Column("payload_digest", sa.String(64), nullable=False),
        sa.Column(
            "project_id", sa.String(36), sa.ForeignKey("projects.id", ondelete="SET NULL")
        ),
        sa.UniqueConstraint("owner_user_id", "request_id", name="uq_project_creation_request"),
    )


def downgrade():
    op.drop_table("project_creation_requests")
