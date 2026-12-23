import { useId } from 'react'
import Icon from './icons'

export function Card({ children, className = '' }) {
  return <div className={`card p-5 ${className}`}>{children}</div>
}

export function PageHeader({ title, subtitle, action }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-3xl font-bold leading-tight tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

const TONES = {
  slate: 'bg-slate-50 text-slate-600 ring-slate-500/20',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  red: 'bg-red-50 text-red-700 ring-red-600/20',
  yellow: 'bg-amber-50 text-amber-700 ring-amber-600/25',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/20',
  lime: 'bg-brand-50 text-brand-700 ring-brand-600/20',
}

// Consistent colours for common statuses. Used when a page does not pick a specific tone.
const STATUS_TONE = {
  paid: 'green', approved: 'green', active: 'green', finalized: 'green', filed: 'green', matched: 'green',
  pending: 'yellow', partial: 'yellow', high: 'yellow', unpaid: 'yellow',
  failed: 'red', overdue: 'red', cancelled: 'red', rejected: 'red', inactive: 'red',
  submitted: 'blue', draft: 'slate',
}

export function Badge({ children, tone = 'slate' }) {
  const resolved = tone === 'slate' && typeof children === 'string' ? STATUS_TONE[children.toLowerCase()] || 'slate' : tone
  return <span className={`badge ${TONES[resolved] || TONES.slate}`}>{children}</span>
}

export function EmptyState({ title, subtitle, action, icon = 'inbox', variant = 'default', children }) {
  const hero = variant === 'hero'
  return (
    <div className={`flex flex-col items-center px-6 text-center ${hero ? 'py-14 sm:py-16' : 'py-12'}`}>
      <div className={hero ? 'rounded-full bg-brand-50/70 p-3' : ''}>
        <div className={hero ? 'rounded-full bg-brand-100/70 p-3' : ''}>
          <div
            className={`flex items-center justify-center rounded-xl bg-white text-brand-600 shadow-card ring-1 ring-brand-100 ${
              hero ? 'h-14 w-14' : 'h-11 w-11'
            }`}
          >
            <Icon name={icon} className={hero ? 'h-7 w-7' : 'h-5 w-5'} />
          </div>
        </div>
      </div>
      <p className={`font-semibold text-slate-900 ${hero ? 'mt-5 text-lg' : 'mt-4 text-sm'}`}>{title}</p>
      {subtitle && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">{subtitle}</p>}
      {action && <div className="mt-5">{action}</div>}
      {children}
    </div>
  )
}

export function Spinner() {
  return (
    <div className="flex items-center justify-center py-16" role="status" aria-label="Loading">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-100 border-t-brand-700" />
    </div>
  )
}

export function ErrorBanner({ message }) {
  if (!message) return null
  return (
    <div
      role="alert"
      className="col-span-full mb-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
    >
      <Icon name="alert" className="mt-0.5 h-4 w-4" />
      <span>{typeof message === 'string' ? message : Array.isArray(message) ? message.map(item => `${item.loc?.join('.') || 'Validation'}: ${item.msg || JSON.stringify(item)}`).join(' | ') : message.message || JSON.stringify(message)}</span>
    </div>
  )
}

// Columns whose header looks numeric are right-aligned (header + cells) purely via CSS.
const NUMERIC_COLUMN = /^(amount|qty|rate|gst%|taxable|cgst|sgst|igst|total)$/i

export function Table({ columns, rows, renderRow, emptyText = 'No records found' }) {
  const id = 't' + useId().replace(/[^a-zA-Z0-9]/g, '')
  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyText} />
  }
  const numeric = columns.map((c, i) => (NUMERIC_COLUMN.test(c) ? i + 1 : null)).filter(Boolean)
  return (
    <div className="-mx-5 overflow-x-auto">
      {numeric.length > 0 && (
        <style>
          {numeric.map((n) => `.${id} th:nth-child(${n}),.${id} td:nth-child(${n}){text-align:right}`).join('')}
        </style>
      )}
      <table className={`data-table ${id} min-w-[640px] w-full text-sm`}>
        <thead>
          <tr className="border-y border-slate-200 bg-slate-50/80 text-left">
            {columns.map((c, i) => (
              <th
                key={`${c}-${i}`}
                className="whitespace-nowrap px-5 py-2.5 text-[12px] font-semibold uppercase tracking-wider text-slate-500"
              >
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{rows.map((row, i) => renderRow(row, i))}</tbody>
      </table>
    </div>
  )
}

export function RequireActiveCompany({ activeCompanyId, children }) {
  if (!activeCompanyId) {
    return (
      <Card>
        <EmptyState
          icon="companies"
          title="Select a company first"
          subtitle="Choose or add a company from the top bar to continue."
        />
      </Card>
    )
  }
  return children
}

export function StatCard({ label, value, tone = 'default', icon }) {
  const accent = tone === 'accent'
  return (
    <div className={`card p-4 ${accent ? '!border-brand-200 !bg-brand-50/60' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[14px] font-medium text-slate-500">{label}</p>
        {icon && (
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
              accent ? 'bg-white text-brand-700 ring-1 ring-brand-100' : 'bg-slate-50 text-slate-500 ring-1 ring-slate-200/70'
            }`}
          >
            <Icon name={icon} className="h-4 w-4" />
          </span>
        )}
      </div>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums text-slate-900">{value}</p>
    </div>
  )
}
