"""Persistent individual decisions, claims and retained skill identities."""

import sqlalchemy as sa

from alembic import op

revision = "0004_skill_reviews"
down_revision = "0003_extractions"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "skill_reviews",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "owner_user_id",
            sa.String(36),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "project_id",
            sa.String(36),
            sa.ForeignKey("projects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "suggestion_id",
            sa.String(36),
            sa.ForeignKey("skill_suggestions.id", ondelete="CASCADE"),
        ),
        sa.Column("origin", sa.String(10), nullable=False),
        sa.Column("canonical_skill", sa.String(120), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("usage_context", sa.Text(), nullable=False),
        sa.Column("personal_use", sa.Text()),
        sa.Column("decision", sa.String(20), nullable=False),
        sa.Column("source_version", sa.Integer(), nullable=False),
        sa.Column("source_snapshot", sa.JSON(), nullable=False),
        sa.Column("previous_sources", sa.JSON(), nullable=False),
        sa.Column("revision", sa.Integer(), nullable=False),
        sa.Column("reviewed_at", sa.Integer(), nullable=False),
        sa.CheckConstraint(
            "decision IN ('pending', 'confirmed', 'rejected', 'removed')", name="ck_review_decision"
        ),
        sa.CheckConstraint("origin IN ('ai', 'manual')", name="ck_review_origin"),
        sa.CheckConstraint("revision > 0", name="ck_review_revision"),
    )
    op.create_index("ix_skill_reviews_project_id", "skill_reviews", ["project_id"])
    op.create_table(
        "skill_identities",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "project_id",
            sa.String(36),
            sa.ForeignKey("projects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "review_id",
            sa.String(36),
            sa.ForeignKey("skill_reviews.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("normalized_skill", sa.String(120), nullable=False),
        sa.UniqueConstraint("project_id", "normalized_skill", name="uq_project_skill"),
    )
    op.create_table(
        "skill_review_requests",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "owner_user_id",
            sa.String(36),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "project_id",
            sa.String(36),
            sa.ForeignKey("projects.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "review_id",
            sa.String(36),
            sa.ForeignKey("skill_reviews.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("request_id", sa.String(36), nullable=False),
        sa.Column("payload_digest", sa.String(64), nullable=False),
        sa.UniqueConstraint("owner_user_id", "request_id", name="uq_review_request"),
    )


def downgrade():
    op.drop_table("skill_review_requests")
    op.drop_table("skill_identities")
    op.drop_table("skill_reviews")
