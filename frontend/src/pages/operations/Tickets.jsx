import { plainAmount } from "../../business/amount";
import { useState } from 'react'
import { api } from '../../api/client'
import { Card, ErrorBanner } from '../../components/ui/Primitives'
import { Grid, Resource, time, useResource } from './common'

function TicketEditor({ ticket: t, agents, act }) {
  const [status, setStatus] = useState(t.status)
  const [assignee, setAssignee] = useState(t.assignee || '')
  const [note, setNote] = useState(t.internal_note)
  const [resolution, setResolution] = useState(t.resolution)
  const [shared, setShared] = useState(null)
  const [error, setError] = useState('')
  async function inspect() {
    setShared(null)
    setError('')
    try {
      setShared(
        await api.get('/admin/tickets/' + t.id + '/invoice', {
          useCompany: false,
        }),
      )
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <Card>
      <h2 className="text-lg font-semibold">
        #{t.id} · {t.subject}
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        {t.email} · {t.company} · {time(t.at)}
      </p>
      <p className="my-4 whitespace-pre-wrap">{t.description}</p>
      {t.reference && <p className="mb-4 text-sm">Reference · {t.reference}</p>}
      {t.consent_until &&
        new Date(t.consent_until) > new Date() &&
        t.status !== 'Resolved' && (
          <button className="btn-secondary" onClick={inspect}>
            View shared invoice summary
          </button>
        )}
      <ErrorBanner message={error} />
      {shared && (
        <p className="my-3 text-sm">
          {shared.invoice_number} · {shared.invoice_date} · ₹
          {plainAmount(shared.grand_total)} · {shared.status}
        </p>
      )}
      <form
        className="mt-4 grid gap-3 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault()
          act.run(
            () =>
              api.patch(
                '/admin/tickets/' + t.id,
                {
                  version: t.version,
                  status,
                  assignee: assignee || null,
                  internal_note: note,
                  resolution,
                },
                { useCompany: false },
              ),
            'Ticket updated',
          )
        }}
      >
        <label className="label">
          Status
          <select
            className="input"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {['Open', 'In progress', 'Resolved'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className="label">
          Assigned to
          <select
            className="input"
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
          >
            <option value="">Unassigned</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.email}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          Internal note
          <textarea
            className="input"
            maxLength={4000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <label className="label">
          Customer update or resolution
          <textarea
            className="input"
            required={status === 'Resolved'}
            maxLength={4000}
            value={resolution}
            onChange={(e) => setResolution(e.target.value)}
          />
        </label>
        <button className="btn-primary justify-self-start" disabled={act.busy}>
          Save ticket
        </button>
      </form>
    </Card>
  )
}

export default function Tickets({ data, act }) {
  const agents = useResource('/admin/agents')
  const [id, setId] = useState(null)
  const selected = data.find((t) => t.id === id)
  return (
    <div className="space-y-4">
      <Card>
        <Grid
          columns={[
            'Ticket',
            'Company',
            'Customer',
            'Status',
            'Assigned to',
            'Action',
          ]}
          rows={data.map((t) => [
            t.id,
            '#' + t.id + ' ' + t.subject,
            t.company,
            t.email,
            t.status,
            t.assigned_email || 'Unassigned',
            <button className="btn-secondary" onClick={() => setId(t.id)}>
              Open ticket
            </button>,
          ])}
        />
      </Card>
      {selected && (
        <Resource resource={agents}>
          {(list) => (
            <TicketEditor
              key={selected.id + ':' + selected.version}
              ticket={selected}
              agents={list}
              act={act}
            />
          )}
        </Resource>
      )}
    </div>
  )
}
