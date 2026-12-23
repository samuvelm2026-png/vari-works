"""Platform operations and customer support."""

from alembic import op

revision = "20261202_operations"
down_revision = "20261129_itc"
branch_labels = depends_on = None


def upgrade():
    statements = [
        "ALTER TABLE users ADD COLUMN is_support boolean NOT NULL DEFAULT false",
        """CREATE TABLE platform_events (
         id bigserial PRIMARY KEY, at timestamptz NOT NULL DEFAULT now(),
         actor text NOT NULL, action text NOT NULL, target text NOT NULL, detail text NOT NULL)""",
        """CREATE TABLE company_features (company_id uuid REFERENCES companies ON DELETE CASCADE,
         feature text, enabled boolean NOT NULL, PRIMARY KEY(company_id,feature))""",
        """CREATE TABLE processing_jobs (id bigserial PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies,
         at timestamptz NOT NULL DEFAULT now(), operation text NOT NULL, status text NOT NULL,
         detail text NOT NULL, errors jsonb NOT NULL DEFAULT '[]', retry_of bigint UNIQUE REFERENCES processing_jobs)""",
        """CREATE TABLE support_tickets (id bigserial PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies,
         customer_id uuid NOT NULL REFERENCES users, subject text NOT NULL, description text NOT NULL,
         version integer NOT NULL DEFAULT 1, reference text NOT NULL DEFAULT '', assignee uuid REFERENCES users, status text NOT NULL DEFAULT 'Open',
         internal_note text NOT NULL DEFAULT '', resolution text NOT NULL DEFAULT '',
         invoice_id uuid REFERENCES invoices, consent_until timestamptz, at timestamptz NOT NULL DEFAULT now())""",
        """CREATE TABLE compliance_reminders (id bigserial PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies,
         recipient uuid NOT NULL REFERENCES users, period text NOT NULL, form text NOT NULL, at timestamptz NOT NULL DEFAULT now(),
         UNIQUE(company_id,recipient,period,form))""",
        """CREATE TABLE membership_requests (id bigserial PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies,
         target uuid NOT NULL REFERENCES users, before_role text NOT NULL, requested_role text NOT NULL,
         requested_by uuid NOT NULL REFERENCES users, status text NOT NULL DEFAULT 'Pending', at timestamptz NOT NULL DEFAULT now())""",
        "CREATE INDEX ix_jobs_company_time ON processing_jobs(company_id,at)",
        "CREATE INDEX ix_ticket_customer ON support_tickets(customer_id, company_id)",
        "CREATE UNIQUE INDEX ix_pending_role ON membership_requests(company_id,target) WHERE status='Pending'",
    ]
    for statement in statements:
        op.execute(statement)


def downgrade():
    for table in [
        "membership_requests",
        "compliance_reminders",
        "support_tickets",
        "processing_jobs",
        "company_features",
        "platform_events",
    ]:
        op.execute(f"DROP TABLE {table}")
    op.drop_column("users", "is_support")
