"""Versioned, unconfirmed extraction runs and suggestions."""

import sqlalchemy as sa

from alembic import op

revision = "0003_extractions"
down_revision = "0002_projects"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "extraction_runs",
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
        sa.Column("request_id", sa.String(36), nullable=False),
        sa.Column("project_version", sa.Integer(), nullable=False),
        sa.Column("input_snapshot", sa.JSON(), nullable=False),
        sa.Column("provider", sa.String(20), nullable=False),
        sa.Column("requested_model", sa.String(200), nullable=False),
        sa.Column("model", sa.String(200)),
        sa.Column("prompt_version", sa.String(80), nullable=False),
        sa.Column("output_language", sa.String(2), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("error_code", sa.String(80)),
        sa.Column("questions", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.Integer(), nullable=False),
        sa.Column("deadline_at", sa.Integer(), nullable=False),
        sa.Column("finished_at", sa.Integer()),
        sa.UniqueConstraint("owner_user_id", "request_id", name="uq_run_owner_request"),
        sa.CheckConstraint("status IN ('processing', 'succeeded', 'failed')", name="ck_run_status"),
    )
    op.create_index("ix_run_project_created", "extraction_runs", ["project_id", "created_at", "id"])
    op.create_table(
        "skill_suggestions",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "run_id",
            sa.String(36),
            sa.ForeignKey("extraction_runs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("canonical_skill", sa.String(120), nullable=False),
        sa.Column("normalized_skill", sa.String(120), nullable=False),
        sa.Column("category", sa.String(40), nullable=False),
        sa.Column("usage_context", sa.Text(), nullable=False),
        sa.Column("source_excerpt", sa.Text(), nullable=False),
        sa.Column("evidence_level", sa.String(20), nullable=False),
        sa.Column("confidence_note", sa.Text(), nullable=False),
        sa.Column("requires_confirmation", sa.Boolean(), nullable=False),
        sa.UniqueConstraint("run_id", "normalized_skill", name="uq_run_skill"),
        sa.CheckConstraint("evidence_level = 'self_reported'", name="ck_suggestion_evidence"),
        sa.CheckConstraint("requires_confirmation = 1", name="ck_suggestion_unconfirmed"),
    )


def downgrade():
    op.drop_table("skill_suggestions")
    op.drop_table("extraction_runs")
