"""Small authored job catalog; user evidence stays in existing review tables."""

import sqlalchemy as sa

from alembic import op

revision = "0005_jobs"
down_revision = "0004_skill_reviews"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "jobs",
        sa.Column("id", sa.String(80), primary_key=True),
        *[
            sa.Column(name, sa.JSON(), nullable=False)
            for name in (
                "title",
                "employer",
                "description",
                "location",
                "required",
                "preferred",
                "nontechnical",
                "source_name",
            )
        ],
        sa.Column("role", sa.String(30), nullable=False),
        sa.Column("level", sa.String(20), nullable=False),
        sa.Column("arrangement", sa.String(20), nullable=False),
        sa.Column("employment_type", sa.String(20), nullable=False),
        sa.Column("is_demo", sa.Boolean(), nullable=False),
        sa.Column("source_url", sa.String(2048)),
        *[
            sa.Column(name, sa.String(10))
            for name in (
                "prepared_at",
                "published_at",
                "last_checked_at",
                "expires_at",
            )
        ],
        sa.Column("status", sa.String(10), nullable=False),
        sa.CheckConstraint(
            "status IN ('active', 'stale', 'expired', 'removed')", name="ck_job_status"
        ),
        sa.CheckConstraint(
            "NOT is_demo OR (source_url IS NULL AND published_at IS NULL "
            "AND last_checked_at IS NULL AND prepared_at IS NOT NULL)",
            name="ck_job_demo_source",
        ),
    )


def downgrade():
    op.drop_table("jobs")
