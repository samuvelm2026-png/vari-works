from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
revision = '20261129_itc'
down_revision = '20261129_sequence'
branch_labels = None
depends_on = None
def upgrade():
    op.create_table('itc_statements', sa.Column('id',sa.UUID(),primary_key=True),sa.Column('company_id',sa.UUID(),sa.ForeignKey('companies.id',ondelete='CASCADE'),nullable=False),sa.Column('period',sa.String(7),nullable=False),sa.Column('rows',JSONB(),nullable=False),sa.Column('created_at',sa.DateTime(timezone=True),server_default=sa.func.now(),nullable=False),sa.Column('updated_at',sa.DateTime(timezone=True),server_default=sa.func.now(),nullable=False),sa.UniqueConstraint('company_id','period',name='uq_itc_company_period'))
def downgrade():
    op.drop_table('itc_statements')
