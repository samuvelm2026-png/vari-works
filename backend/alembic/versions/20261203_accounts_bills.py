"""Account recovery, Google identities and company-owned bill originals."""

from alembic import op

revision = "20261203_accounts_bills"
down_revision = "20261202_operations"
branch_labels = depends_on = None


def upgrade():
    op.execute(
        "ALTER TABLE users ADD COLUMN session_version integer NOT NULL DEFAULT 0, ADD COLUMN google_subject text UNIQUE"
    )
    op.execute("""CREATE TABLE account_links (
        user_id uuid REFERENCES users ON DELETE CASCADE, purpose text NOT NULL, digest text UNIQUE NOT NULL,
        issued_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
        PRIMARY KEY(user_id,purpose))""")
    op.execute(
        """CREATE TABLE private_bills (
        id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies ON DELETE CASCADE,
        filename text NOT NULL, mime text NOT NULL, content bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now())"""
    )
    op.execute(
        "CREATE INDEX private_bill_history ON private_bills(company_id, created_at DESC)"
    )


def downgrade():
    op.drop_table("private_bills")
    op.drop_table("account_links")
    op.execute(
        "ALTER TABLE users DROP COLUMN google_subject, DROP COLUMN session_version"
    )
