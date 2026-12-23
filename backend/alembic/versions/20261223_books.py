from alembic import op

revision = "20261223_books"
down_revision = "20261222_billing"
branch_labels = depends_on = None


def upgrade():
    op.execute(
        """CREATE TABLE book_events(id uuid PRIMARY KEY,company_id uuid NOT NULL REFERENCES companies(id),seq bigserial,kind text NOT NULL,day date NOT NULL,data jsonb NOT NULL)"""
    )
    op.execute("CREATE INDEX book_scope ON book_events(company_id,seq)")
    op.execute(
        "ALTER TABLE invoice_line_items ADD COLUMN item_id uuid, ADD COLUMN stock_id uuid"
    )


def downgrade():
    op.execute(
        "ALTER TABLE invoice_line_items DROP COLUMN item_id, DROP COLUMN stock_id"
    )
    op.execute("DROP TABLE book_events")
