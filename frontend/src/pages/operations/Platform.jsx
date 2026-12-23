import { useState } from 'react'
import { api } from '../../api/client'
import { Card, PageHeader } from '../../components/ui/Primitives'
import { useAuth } from '../../context/AuthContext'
import {
  Grid,
  Period,
  Resource,
  Search,
  Stats,
  monthNow,
  time,
  titles,
  useAction,
  useResource,
} from './common'
import Tickets from './Tickets'

const opt = { useCompany: false }
const matches = (word, ...values) =>
  values.some((x) =>
    String(x ?? '')
      .toLowerCase()
      .includes(word.trim().toLowerCase()),
  )
const labels = {
  ocr: 'Bill scanner (OCR)',
  'bulk-upload': 'Bulk upload',
  einvoice: 'E-invoice',
  reports: 'Reports',
}

function Companies({ data, features, act }) {
  const [search, setSearch] = useState('')
  const [id, setId] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('viewer')
  const listed = data.filter((c) =>
    matches(search, c.name, c.gstin, ...c.members.map((m) => m.email)),
  )
  const company = listed.find((c) => c.id === id) || listed[0]
  async function propose(e) {
    e.preventDefault()
    await act.run(
      () =>
        api.post(
          '/admin/companies/' + company.id + '/membership-requests',
          { email: email.trim(), role },
          opt,
        ),
      'Sent to the company owner for approval',
    )
  }
  return (
    <>
      <Search
        value={search}
        onChange={setSearch}
        label="Find company by name, GSTIN or member"
      />
      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(180px,1fr)_2fr]">
        <Card>
          {listed.map((c) => (
            <button
              key={c.id}
              aria-pressed={company?.id === c.id}
              className={
                'mb-2 block w-full rounded-lg p-3 text-left ' +
                (company?.id === c.id
                  ? 'bg-brand-100 text-brand-900'
                  : 'hover:bg-slate-50')
              }
              onClick={() => {
                setId(c.id)
                setEmail('')
              }}
            >
              <b>{c.name}</b>
              <small className="block">{c.gstin}</small>
            </button>
          ))}
          {!listed.length && 'No matching companies'}
        </Card>
        {company && (
          <Card>
            <h2 className="text-lg font-semibold">{company.name}</h2>
            <p className="mb-4 text-xs">
              {company.gstin} · {company.is_active ? 'Active' : 'Disabled'}
            </p>
            {features ? (
              Object.entries(company.features).map(([k, on]) => (
                <div
                  className="flex items-center justify-between border-t py-3"
                  key={k}
                >
                  <span>{labels[k]}</span>
                  <button
                    className="btn-secondary"
                    disabled={act.busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          `${on ? 'Disable' : 'Enable'} ${labels[k]} for ${company.name}?`,
                        )
                      )
                        act.run(() =>
                          api.patch(
                            '/admin/companies/' + company.id + '/features/' + k,
                            { enabled: !on },
                            opt,
                          ),
                        )
                    }}
                  >
                    {on ? 'Disable' : 'Enable'}
                  </button>
                </div>
              ))
            ) : (
              <>
                <Grid
                  columns={['Member', 'Email', 'Role']}
                  rows={company.members.map((m) => [
                    m.user_id,
                    m.full_name || '—',
                    m.email,
                    m.role,
                  ])}
                />
                <form
                  onSubmit={propose}
                  className="mt-5 grid gap-3 border-t pt-4"
                >
                  <h3 className="font-semibold">Request membership change</h3>
                  <label className="label">
                    Registered email
                    <input
                      className="input"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  <label className="label">
                    New role
                    <select
                      className="input"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      {['owner', 'accountant', 'staff', 'viewer', 'remove'].map(
                        (v) => (
                          <option key={v} value={v}>
                            {v === 'remove' ? 'Remove from this company' : v}
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <button
                    className="btn-primary justify-self-start"
                    disabled={act.busy}
                  >
                    Request owner approval
                  </button>
                </form>
              </>
            )}
          </Card>
        )}
      </div>
    </>
  )
}

function downloadErrors(job) {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          company: job.company,
          operation: job.operation,
          detail: job.detail,
          errors: job.errors,
        },
        null,
        2,
      ),
    ],
    { type: 'application/json' },
  )
  const url = URL.createObjectURL(blob),
    a = document.createElement('a')
  a.href = url
  a.download = 'job-' + job.id + '-errors.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function Platform({ section }) {
  const { user } = useAuth()
  const [period, setPeriod] = useState(monthNow)
  const [search, setSearch] = useState(
    () => new URLSearchParams(window.location.search).get('customer') || '',
  )
  const [status, setStatus] = useState('All')
  const [day, setDay] = useState('')
  const monthly = ['usage', 'compliance'].includes(section)
  const path = section === 'features' ? 'companies' : section
  const res = useResource(
    '/admin/' + path + (monthly ? '?period=' + period : ''),
  )
  const act = useAction(res.reload)
  return (
    <>
      <PageHeader title={titles[section]} />
      {act.feedback}
      {monthly && (
        <div className="mb-3 max-w-xs">
          <Period value={period} onChange={setPeriod} />
        </div>
      )}
      {['compliance', 'activity', 'tickets', 'failures', 'usage'].includes(
        section,
      ) && (
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <Search
            label={
              section === 'activity'
                ? 'Search actor, action or target'
                : 'Search records'
            }
            value={search}
            onChange={setSearch}
          />
          {section === 'activity' && (
            <label className="label">
              Date
              <input
                type="date"
                className="input"
                value={day}
                onChange={(e) => setDay(e.target.value)}
              />
            </label>
          )}
          {section === 'compliance' && (
            <label className="label">
              Filing status
              <select
                className="input"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                {['All', 'Unconfirmed', 'Preparing', 'Ready', 'Filed'].map(
                  (s) => (
                    <option key={s}>{s}</option>
                  ),
                )}
              </select>
            </label>
          )}
        </div>
      )}
      <Resource resource={res}>
        {(data) => {
          if (section === 'companies' || section === 'features')
            return (
              <Companies
                data={data}
                features={section === 'features'}
                act={act}
              />
            )
          if (section === 'tickets')
            return (
              <Tickets
                data={data.filter((t) =>
                  matches(
                    search,
                    t.email,
                    t.company,
                    t.subject,
                    t.status,
                    t.id,
                    t.reference,
                  ),
                )}
                act={act}
              />
            )
          if (section === 'activity')
            return (
              <Card>
                <Grid
                  columns={['Time', 'Actor', 'Action', 'Target', 'Detail']}
                  rows={data
                    .filter(
                      (e) =>
                        matches(
                          search,
                          e.actor,
                          e.action,
                          e.target,
                          e.detail,
                        ) &&
                        (!day ||
                          new Date(e.at).toLocaleDateString('sv-SE') === day),
                    )
                    .map((e) => [
                      e.id,
                      time(e.at),
                      e.actor,
                      e.action,
                      e.target,
                      e.detail,
                    ])}
                />
              </Card>
            )
          if (section === 'failures')
            return (
              <Card>
                <Grid
                  columns={[
                    'Time',
                    'Company',
                    'Operation',
                    'Failure',
                    'Action',
                  ]}
                  rows={data
                    .filter((j) =>
                      matches(search, j.company, j.operation, j.detail),
                    )
                    .map((j) => [
                      j.id,
                      time(j.at),
                      j.company,
                      j.operation,
                      <div>
                        {j.detail}
                        {j.errors.length > 0 && (
                          <small className="block">
                            {j.errors.length} validation issues
                          </small>
                        )}
                      </div>,
                      <div className="grid gap-2">
                        <button
                          className="btn-secondary"
                          onClick={() => downloadErrors(j)}
                        >
                          Error report
                        </button>
                        {j.retry_status
                          ? 'Retry: ' + j.retry_status
                          : user.is_admin &&
                            j.operation.startsWith('reports/') && (
                              <button
                                disabled={act.busy}
                                className="btn-primary"
                                onClick={() =>
                                  act.run(
                                    () =>
                                      api.post(
                                        '/admin/failures/' + j.id + '/retry',
                                        {},
                                        opt,
                                      ),
                                    'Retry recorded',
                                  )
                                }
                              >
                                Retry report
                              </button>
                            )}
                      </div>,
                    ])}
                />
              </Card>
            )
          if (section === 'compliance')
            return (
              <Card>
                <p className="mb-4 text-sm">
                  Dates follow the workspace calendar. Filing status is reported
                  by the company. Open differences use the uploaded ITC
                  statement.
                </p>
                <Grid
                  columns={[
                    'Company',
                    'Return',
                    'Due date',
                    'Filing status',
                    'Open differences',
                    'Reminder',
                  ]}
                  rows={data
                    .filter(
                      (r) =>
                        matches(search, r.company, r.form) &&
                        (status === 'All' ||
                          r.status.toLowerCase() === status.toLowerCase()),
                    )
                    .map((r) => [
                      r.company_id + r.form,
                      r.company,
                      r.form,
                      r.due,
                      r.status,
                      r.reconciliation ?? 'No statement',
                      <button
                        className="btn-secondary"
                        disabled={
                          act.busy || r.status.toLowerCase() === 'filed'
                        }
                        onClick={() =>
                          act.run(() =>
                            api.post(
                              '/admin/compliance/' +
                                r.company_id +
                                '/remind?period=' +
                                period +
                                '&form=' +
                                r.form,
                              {},
                              opt,
                            ),
                          )
                        }
                      >
                        Send in-app
                      </button>,
                    ])}
                />
              </Card>
            )
          const list = data.filter((r) => matches(search, r.company))
          const sum = (k) => list.reduce((n, r) => n + Number(r[k]), 0)
          return (
            <>
              <Stats
                items={[
                  ['Active companies', list.filter((r) => r.active).length],
                  ['Invoices created', sum('invoices')],
                  ['OCR requests', sum('scans')],
                  ['Import requests', sum('uploads')],
                ]}
              />
              <Card>
                <p className="mb-4 text-sm">
                  Active companies created an invoice or ran a tracked operation
                  during the selected month. Request tracking starts with this
                  upgrade.
                </p>
                <Grid
                  columns={[
                    'Company',
                    'Invoices',
                    'OCR',
                    'Imports',
                    'Reports',
                    'Failures',
                  ]}
                  rows={list.map((r) => [
                    r.id,
                    r.company,
                    r.invoices,
                    r.scans,
                    r.uploads,
                    r.reports,
                    r.failures,
                  ])}
                />
              </Card>
            </>
          )
        }}
      </Resource>
    </>
  )
}
