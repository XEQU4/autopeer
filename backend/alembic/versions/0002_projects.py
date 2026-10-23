"""Private project drafts, following the accounts migration."""

import sqlalchemy as sa

from alembic import op

revision = "0002_projects"
down_revision = "0001_accounts"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "projects",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column(
            "owner_user_id",
            sa.String(36),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("kind", sa.String(20)),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("personal_role", sa.String(200), nullable=False),
        sa.Column("personal_contribution", sa.Text(), nullable=False),
        sa.Column("start_month", sa.String(7)),
        sa.Column("end_month", sa.String(7)),
        sa.Column("ongoing", sa.Boolean(), nullable=False),
        sa.Column("state", sa.String(10), nullable=False),
        sa.Column("version", sa.Integer(), nullable=False),
        sa.Column("created_at", sa.Integer(), nullable=False),
        sa.Column("updated_at", sa.Integer(), nullable=False),
        sa.CheckConstraint("state = 'draft'", name="ck_projects_draft"),
        sa.CheckConstraint("version > 0", name="ck_projects_version"),
    )
    op.create_index(
        "ix_projects_owner_updated_id", "projects", ["owner_user_id", "updated_at", "id"]
    )


def downgrade():
    op.drop_table("projects")
