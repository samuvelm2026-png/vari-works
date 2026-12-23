"""Company billing documents, contact directory and immutable settlements."""

from alembic import op

revision = "20261222_billing"
down_revision = "20261203_accounts_bills"
branch_labels = depends_on = None


def upgrade():
    op.execute("""CREATE TABLE business_records (
      id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies(id),
      kind text NOT NULL, data jsonb NOT NULL, state text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
    )""")
    op.execute("CREATE INDEX record_scope ON business_records(company_id,kind)")
    op.execute(
        "CREATE UNIQUE INDEX item_codes ON business_records(company_id,lower(data->>'sku')) WHERE kind='items' AND data->>'sku'<>''"
    )
    op.execute(
        "CREATE UNIQUE INDEX layout_scope ON business_records(company_id) WHERE kind='branding'"
    )
    op.execute("ALTER TABLE invoices ADD COLUMN billing jsonb NOT NULL DEFAULT '{}'")
    op.execute("""CREATE TABLE settlements (
        id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies(id),
        invoice_id uuid NOT NULL REFERENCES invoices(id), kind text NOT NULL,
        amount numeric(14,2) NOT NULL CHECK(amount>0), method text NOT NULL,
        reference text NOT NULL, posted date NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
    )""")
    op.execute("CREATE INDEX settlement_scope ON settlements(company_id, invoice_id)")


def downgrade():
    op.drop_table("settlements")
    op.drop_column("invoices", "billing")
    op.drop_table("business_records")
