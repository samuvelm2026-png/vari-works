import Skeleton from "../components/ui/Skeleton";
import SearchField from '../components/ui/SearchField'
import { Users, Building2, Activity, CalendarCheck, History, MessagesSquare, SlidersHorizontal, ChartColumn, UserCheck, UserX } from 'lucide-react'
import AccountMenu from '../components/AccountMenu'
import { useEffect, useRef, useState } from 'react'
import Platform from './operations/Platform'
import { titles, useResource } from './operations/common'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api } from '../api/client'
import { Badge, Card, EmptyState, ErrorBanner, PageHeader, Spinner, Table } from '../components/ui/Primitives'
import Icon from '../components/ui/icons'
import logo from '../assets/logo.png'

const moduleIcons = {customers: Users, companies: Building2, failures: Activity, compliance: CalendarCheck, activity: History, tickets: MessagesSquare, features: SlidersHorizontal, usage: ChartColumn}
const summaryIcons = { All: Users, Active: UserCheck, Disabled: UserX }
const path = '/admin/customers'
const options = { useCompany: false }
const filters = ['All', 'Active', 'Disabled']

function Status({ active }) {
  return <Badge tone={active ? 'green' : 'red'}>{active ? 'Active' : 'Disabled'}</Badge>
}

export default function Admin() {
  const { user, loading, logout } = useAuth()
  const {section} = useParams()
  if (loading) return <Spinner />
  if (!user?.is_admin && !user?.is_support) return <Navigate to="/admin/login" replace />
  const modules = user.is_admin ? {customers:'Customer admin',...titles} : {tickets:titles.tickets,failures:titles.failures}
  const active = section || 'customers'
  if (!Object.hasOwn(modules,active)) return <Navigate to={user.is_admin ? '/admin' : '/admin/tickets'} replace />
  return <div className="min-h-[100dvh] bg-surface lg:flex">
    <aside className="workspace-sidebar flex flex-wrap items-center gap-3 bg-brand-900 px-5 py-4 text-white lg:sticky lg:top-0 lg:h-[100dvh] lg:w-60 lg:shrink-0 lg:flex-col lg:items-stretch lg:py-6">
      <div className="flex items-center gap-3"><img src={logo} alt="VariWorks logo" className="h-10 w-10 rounded-lg bg-white object-contain" />
        <div><div className="font-semibold">VariWorks</div><div className="text-xs text-brand-200">Administration</div></div>
      </div>
      <nav aria-label="Admin modules" className="flex max-w-full gap-1 overflow-x-auto lg:overflow-y-auto lg:mt-5 lg:flex-col">{Object.entries(modules).map(([key,label])=> {
        const ModuleIcon = moduleIcons[key]
        return <Link key={key} to={key==='customers'?'/admin':'/admin/'+key} aria-current={active===key?'page':undefined} className={'flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm '+(active===key?'bg-white/15 font-semibold text-white':'text-brand-200 hover:bg-white/10')}><ModuleIcon size={17} aria-hidden="true"/>{label}</Link>})}</nav>
    </aside>
    <main key={active} className="vw-route mx-auto min-w-0 max-w-[1280px] flex-1 p-4 sm:p-8 lg:p-10"><header className="mb-5 flex items-center justify-between gap-2 text-sm text-slate-600"><span>Administration　›　{modules[active]}</span><AccountMenu email={user.email} onLogout={logout}/></header>{active==='customers'?<Directory />:<Platform key={active} section={active}/>}</main>
  </div>
}

function Details({ customer, onClose, onUpdate }) {
  const dialog = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])
  const tickets = useResource('/admin/tickets?customer_id='+customer.id)
  async function supportAccess() {
    if (!window.confirm((customer.is_support?'Revoke':'Grant')+' support operator access for '+customer.email+'?')) return
    setBusy(true); setError('')
    try {
      await api.patch(path+'/'+customer.id+'/support-role',{enabled:!customer.is_support},options)
      onUpdate(customer.id,customer.is_active,!customer.is_support)
    } catch(err) {setError(err.message)} finally {setBusy(false)}
  }
  const action = customer.is_active ? 'Disable access' : 'Enable access'
  async function changeAccess() {
    const reason = window.prompt('Reason for changing access for '+customer.email)
    if (!reason?.trim()) return
    if (!window.confirm(`${action} for ${customer.email}?`)) return
    setBusy(true)
    setError('')
    try {
      const active = !customer.is_active
      await api.patch(`${path}/${customer.id}`, { is_active: active, reason }, options)
      onUpdate(customer.id, active)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return <dialog ref={dialog} aria-labelledby="detail-title" onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    className="fixed inset-y-0 left-auto right-0 m-0 h-[100dvh] max-h-none w-full max-w-md overflow-y-auto bg-white p-6 text-slate-700 shadow-pop backdrop:bg-slate-950/40">
    <div className="flex items-center justify-between border-b pb-4"><h2 id="detail-title" className="text-lg font-semibold">Customer details</h2>
      <button autoFocus className="btn-secondary" disabled={busy} onClick={onClose}>Close</button></div>
    <h3 className="mt-6 break-words text-xl font-semibold">{customer.name || customer.email}</h3>
    <div className="mt-2"><Status active={customer.is_active} /></div>
    <dl className="my-6 space-y-3 text-sm"><div><dt className="label">Email</dt><dd className="break-all">{customer.email}</dd></div>
      <div><dt className="label">Phone</dt><dd>{customer.phone || 'Not provided'}</dd></div></dl>
    <h3 className="border-t pt-5 font-semibold">Linked companies</h3>
    {customer.memberships.length ? <ul className="mt-2 divide-y">{customer.memberships.map(m =>
      <li key={m.company_id + m.role} className="flex items-center justify-between gap-3 py-3 text-sm"><span>{m.name}</span><span className="capitalize text-brand-700">{m.role}</span></li>)}</ul>
      : <p className="mt-2 text-sm text-slate-500">No linked companies</p>}
    <div className="mt-5 border-t pt-4"><h3 className="font-semibold">Open support tickets</h3>
      <ErrorBanner message={tickets.error}/>{tickets.data && (tickets.data.filter(t=>t.status!=='Resolved').map(t=><p key={t.id}><Link to={'/admin/tickets?customer='+encodeURIComponent(customer.email)} className="text-brand-700">#{t.id} · {t.subject}</Link></p>))}
      {tickets.data && !tickets.data.some(t=>t.status!=='Resolved') && <p className="text-sm">No open tickets</p>}
      <button className="btn-secondary mt-4" disabled={busy} onClick={supportAccess}>{customer.is_support?'Revoke support role':'Grant support role'}</button></div>
    <div className="mt-6 border-t pt-5"><ErrorBanner message={error} />
      <button disabled={busy} onClick={changeAccess} className={customer.is_active ? 'btn-danger' : 'btn-primary'}>{busy ? 'Saving…' : action}</button></div>
  </dialog>
}

function Directory() {
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All')
  const [selectedId, setSelectedId] = useState(null)

  useEffect(() => {
    let current = true
    setLoading(true)
    setError('')
    api.get(path, options)
      .then(data => { if (current) setCustomers(data) })
      .catch(err => { if (current) setError(err.message) })
      .finally(() => { if (current) setLoading(false) })
    return () => { current = false }
  }, [attempt])

  const active = customers.filter(row => row.is_active).length
  const counts = { All: customers.length, Active: active, Disabled: customers.length - active }
  const search = query.trim().toLowerCase()
  const visible = customers.filter(row =>
    (filter === 'All' || row.is_active === (filter === 'Active')) &&
    [row.name, row.email, row.phone, ...row.companies].some(value => value?.toLowerCase().includes(search)))
  const selected = customers.find(row => row.id === selectedId)

  return <>
    <PageHeader title="Customer directory" subtitle="Manage registered customers, their companies and account access." />
    {loading ? <Skeleton variant="list" /> : error ? <><ErrorBanner message={error} /><button className="btn-secondary" onClick={() => setAttempt(n => n + 1)}>Retry</button></> : <>
      <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-4">{filters.map(key => {
        const SummaryIcon = summaryIcons[key]
        return <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}
          className={`admin-metric rounded-xl border p-3 text-left shadow-card sm:p-5 ${filter === key ? 'border-brand-700 bg-brand-800 text-white' : 'border-slate-200 bg-white hover:border-brand-300'}`}>
          <span className="block text-xs font-medium sm:text-sm">{key === 'All' ? 'Total customers' : key}</span>
          <SummaryIcon size={20} aria-hidden="true"/><strong className="mt-2 block text-3xl tabular-nums">{counts[key]}</strong>
        </button>})}</div>
      <Card><div className="mb-4 flex flex-wrap items-end gap-3">
        <SearchField label="Search customers" placeholder="Name, email, phone or company" value={query} onChange={setQuery}/>
        <label className="text-sm font-medium">Status<select className="input mt-1" value={filter} onChange={e => setFilter(e.target.value)}>{filters.map(f => <option key={f}>{f}</option>)}</select></label>
      </div>
      {visible.length ? <Table columns={['Customer', 'Company', 'Phone', 'Status', 'Actions']} rows={visible} renderRow={row =>
        <tr key={row.id}><td className="px-5 py-3"><div className="font-semibold text-slate-900">{row.name || row.email}</div>{row.name && <div className="text-xs text-slate-500">{row.email}</div>}</td>
          <td className="px-5 py-3">{row.companies.join(', ') || '—'}</td><td className="px-5 py-3">{row.phone || '—'}</td>
          <td className="px-5 py-3"><Status active={row.is_active} /></td><td className="px-5 py-3"><button className="btn-secondary" onClick={() => setSelectedId(row.id)}>View details</button></td></tr>} />
        : <EmptyState title={customers.length ? 'No matching customers' : 'No registered customers yet'} />}
      </Card>
    </>}
    {selected && <Details customer={selected} onClose={() => setSelectedId(null)} onUpdate={(id, is_active, is_support) =>
      setCustomers(rows => rows.map(row => row.id === id ? { ...row, is_active, is_support: is_support ?? row.is_support } : row))} />}
  </>
}
