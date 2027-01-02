WITH owners AS (
 SELECT u.id uid,c.id cid FROM users u
 JOIN company_memberships m ON m.user_id=u.id JOIN companies c ON c.id=m.company_id
 WHERE lower(u.email)='studio@example.com' AND u.is_active AND NOT u.is_superuser
 AND NOT u.is_support AND m.role='owner' AND c.legal_name='Nila Design Studio'
 AND c.is_active AND EXISTS (SELECT 1 FROM nila_demo_ready)
)
SELECT json_build_object(
  'users', COALESCE((SELECT json_agg((to_jsonb(r)-'hashed_password'-'google_subject')::text) FROM users r WHERE id=o.uid), '[]'::json),
  'companies', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM companies r WHERE id=o.cid), '[]'::json),
  'company_memberships', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM company_memberships r WHERE company_id=o.cid AND user_id=o.uid), '[]'::json),
  'company_features', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM company_features r WHERE company_id=o.cid), '[]'::json),
  'invoices', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM invoices r WHERE company_id=o.cid), '[]'::json),
  'invoice_line_items', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM invoice_line_items r WHERE invoice_id IN (SELECT id FROM invoices WHERE company_id=o.cid)), '[]'::json),
  'einvoice_records', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM einvoice_records r WHERE invoice_id IN (SELECT id FROM invoices WHERE company_id=o.cid)), '[]'::json),
  'invoice_number_sequences', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM invoice_number_sequences r WHERE company_id=o.cid), '[]'::json),
  'business_records', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM business_records r WHERE company_id=o.cid), '[]'::json),
  'settlements', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM settlements r WHERE company_id=o.cid), '[]'::json),
  'book_events', COALESCE((SELECT json_agg(row_to_json(r)::text ORDER BY seq) FROM book_events r WHERE company_id=o.cid), '[]'::json),
  'challans', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM challans r WHERE company_id=o.cid), '[]'::json),
  'compliance_deadlines', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM compliance_deadlines r WHERE company_id=o.cid), '[]'::json),
  'itc_statements', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM itc_statements r WHERE company_id=o.cid), '[]'::json),
  'private_bills', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM private_bills r WHERE company_id=o.cid), '[]'::json),
  'processing_jobs', COALESCE((SELECT json_agg(row_to_json(r)::text ORDER BY id) FROM processing_jobs r WHERE company_id=o.cid), '[]'::json),
  'support_tickets', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM support_tickets r WHERE company_id=o.cid), '[]'::json),
  'compliance_reminders', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM compliance_reminders r WHERE company_id=o.cid), '[]'::json),
  'notification_reads', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM notification_reads r WHERE company_id=o.cid), '[]'::json),
  'audit_logs', COALESCE((SELECT json_agg(row_to_json(r)::text) FROM audit_logs r WHERE company_id=o.cid), '[]'::json)
) FROM owners o;
