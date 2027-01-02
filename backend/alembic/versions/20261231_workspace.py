"""Personal profile location and company-scoped notification receipts."""
from alembic import op
import sqlalchemy as sa

revision = "20261231_workspace"
down_revision = "20261230_reset_codes"
branch_labels = depends_on = None


def upgrade():
    op.add_column("users", sa.Column("location", sa.String(100), nullable=True))
    op.execute("""CREATE TABLE notification_reads (
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        notice_key varchar(180) NOT NULL,
        read_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, company_id, notice_key)
    )""")


def downgrade():
    op.drop_table("notification_reads")
    op.drop_column("users", "location")
