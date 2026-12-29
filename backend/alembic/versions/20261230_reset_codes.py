"""A non-null attempt count marks an unverified recovery code."""
from alembic import op

revision = "20261230_reset_codes"
down_revision = "20261223_books"
branch_labels = depends_on = None


def upgrade():
    op.execute("ALTER TABLE account_links ADD COLUMN code_attempts smallint")


def downgrade():
    op.execute("DELETE FROM account_links WHERE code_attempts IS NOT NULL")
    op.execute("ALTER TABLE account_links DROP COLUMN code_attempts")
