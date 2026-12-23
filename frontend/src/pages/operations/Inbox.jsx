import { useState } from 'react'
import { api } from '../../api/client'
import { useCompany } from '../../context/CompanyContext'
import { Card, PageHeader } from '../../components/ui/Primitives'
import {
  Grid,
  Period,
  Resource,
  monthNow,
  time,
  useAction,
  useResource,
} from './common'

export default function Inbox() {
  const { activeCompanyId } = useCompany()
  return activeCompanyId ? (
    <CompanyInbox key={activeCompanyId} cid={activeCompanyId} />
  ) : (
    <Card>Select a company to open its support inbox.</Card>
  )
}

function CompanyInbox({ cid }) {
  const resource = useResource('/workspace/inbox', cid)
  const act = useAction(resource.reload)
  const [period, setPeriod] = useState(monthNow)
  const [form, setForm] = useState('GSTR-1')
  const [status, setStatus] = useState('Preparing')
  const [share, setShare] = useState(false)
  async function submit(e) {
    e.preventDefault()
    const el = e.currentTarget
    const values = Object.fromEntries(new FormData(el))
    values.invoice_id = share ? values.invoice_id : null
    await act.run(async () => {
      const result = await api.post('/workspace/tickets', values)
      el.reset()
      setShare(false)
      return result
    }, 'Ticket submitted')
  }
  return (
    <>
      <PageHeader title="Support & reminders" />
      {act.feedback}
      <Resource resource={resource}>
        {(data) => (
          <div className="space-y-4">
            {!!data.approvals.length && (
              <Card>
                <h2 className="mb-4 font-semibold">Company owner approvals</h2>
                <Grid
                  columns={[
                    'Member',
                    'Current role',
                    'Requested role',
                    'Decision',
                  ]}
                  rows={data.approvals.map((r) => [
                    r.id,
                    r.email,
                    r.before_role,
                    r.requested_role,
                    <div className="flex gap-2">
                      {[true, false].map((approve) => (
                        <button
                          className="btn-secondary"
                          key={String(approve)}
                          disabled={act.busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                (approve ? 'Approve' : 'Reject') +
                                  ' change for ' +
                                  r.email +
                                  '?',
                              )
                            )
                              act.run(() =>
                                api.post('/workspace/approvals/' + r.id, {
                                  enabled: approve,
                                }),
                              )
                          }}
                        >
                          {approve ? 'Approve' : 'Reject'}
                        </button>
                      ))}
                    </div>,
                  ])}
                />
              </Card>
            )}
            <Card>
              <h2 className="mb-3 font-semibold">Compliance reminders</h2>
              <Grid
                empty="No reminders for this account"
                columns={['Period', 'Return', 'Received']}
                rows={data.reminders.map((r) => [
                  r.id,
                  r.period,
                  r.form,
                  time(r.at),
                ])}
              />
              {['owner', 'accountant'].includes(data.role) && (
                <form
                  className="mt-4 flex flex-wrap items-end gap-3"
                  onSubmit={(e) => {
                    e.preventDefault()
                    act.run(
                      () =>
                        api.post(
                          '/workspace/filing-status?' +
                            new URLSearchParams({ period, form, status }),
                          {},
                        ),
                      'Company filing status recorded',
                    )
                  }}
                >
                  <Period value={period} onChange={setPeriod} />
                  <label className="label">
                    Return
                    <select
                      className="input"
                      value={form}
                      onChange={(e) => setForm(e.target.value)}
                    >
                      <option>GSTR-1</option>
                      <option>GSTR-3B</option>
                    </select>
                  </label>
                  <label className="label">
                    Company-reported status
                    <select
                      className="input"
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                    >
                      {['Preparing', 'Ready', 'Filed'].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <button className="btn-secondary" disabled={act.busy}>
                    Record status
                  </button>
                </form>
              )}
            </Card>
            <Card>
              <h2 className="mb-4 font-semibold">My support tickets</h2>
              <Grid
                columns={[
                  'Ticket',
                  'Status',
                  'Customer update',
                  'Invoice access',
                ]}
                rows={data.tickets.map((t) => [
                  t.id,
                  '#' + t.id + ' ' + t.subject,
                  t.status,
                  t.resolution || '—',
                  t.consent_until &&
                  new Date(t.consent_until) > new Date() &&
                  t.status !== 'Resolved' ? (
                    <button
                      disabled={act.busy}
                      className="btn-secondary"
                      onClick={() =>
                        act.run(
                          () =>
                            api.post(
                              '/workspace/tickets/' + t.id + '/revoke',
                              {},
                            ),
                          'Consent withdrawn',
                        )
                      }
                    >
                      Withdraw consent
                    </button>
                  ) : (
                    '—'
                  ),
                ])}
              />
            </Card>
            <Card>
              <h2 className="mb-4 font-semibold">New support ticket</h2>
              <form onSubmit={submit} className="grid gap-3">
                <label className="label">
                  Subject
                  <input
                    className="input"
                    required
                    maxLength={160}
                    name="subject"
                  />
                </label>
                <label className="label">
                  Describe the issue
                  <textarea
                    className="input"
                    required
                    maxLength={4000}
                    name="description"
                  />
                </label>
                <label className="label">
                  Invoice or upload reference (optional)
                  <input className="input" maxLength={160} name="reference" />
                </label>
                {['owner', 'accountant'].includes(data.role) && (
                  <label className="text-sm">
                    <input
                      type="checkbox"
                      checked={share}
                      onChange={(e) => setShare(e.target.checked)}
                    />{' '}
                    Allow support to view one invoice summary for 24 hours
                  </label>
                )}
                {share && (
                  <label className="label">
                    Invoice ID (from its details URL)
                    <input className="input" required name="invoice_id" />
                  </label>
                )}
                <button
                  className="btn-primary justify-self-start"
                  disabled={act.busy}
                >
                  Submit ticket
                </button>
              </form>
            </Card>
          </div>
        )}
      </Resource>
    </>
  )
}
