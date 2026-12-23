from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
revision = '20261129_sequence'
down_revision = '20261129_supplier_ref'
branch_labels = None
depends_on = None

def upgrade():
    op.execute('''CREATE TABLE IF NOT EXISTS invoice_number_sequences (
      id UUID PRIMARY KEY, company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      financial_year VARCHAR(9) NOT NULL, direction VARCHAR(10) NOT NULL,
      last_number INTEGER NOT NULL DEFAULT 0,
      CONSTRAINT uq_seq_company_fy_direction UNIQUE(company_id, financial_year, direction))''')
    op.execute('''INSERT INTO invoice_number_sequences (id, company_id, financial_year, direction, last_number)
      SELECT gen_random_uuid(), company_id, financial_year, lower(direction::text),
      max(substring(invoice_number from '[0-9]+$')::integer)
      FROM invoices WHERE invoice_number ~ '/[0-9]+$'
      GROUP BY company_id, financial_year, direction
      ON CONFLICT ON CONSTRAINT uq_seq_company_fy_direction DO UPDATE
      SET last_number = greatest(invoice_number_sequences.last_number, excluded.last_number)''')

def downgrade():
    op.drop_table('invoice_number_sequences')
