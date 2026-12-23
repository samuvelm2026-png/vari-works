from alembic import op
import sqlalchemy as sa
revision = "20261129_supplier_ref"
down_revision = "758bb73de3dc"
branch_labels = None
depends_on = None

def upgrade():
    op.add_column("invoices", sa.Column("supplier_invoice_number", sa.String(50), nullable=True))

def downgrade():
    op.drop_column("invoices", "supplier_invoice_number")
