import { plainAmount } from "../../business/amount";
import { useState } from 'react'
import { useCompany } from '../../context/CompanyContext'
import { gstReturnsApi } from '../../api/modules'
import { PageHeader, Card, RequireActiveCompany, ErrorBanner, Spinner } from '../../components/ui/Primitives'

const currentPeriod = new Date().toISOString().slice(0, 7)
const currentFY = (() => {
  const d = new Date()
  const startYear = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1
  return `${startYear}-${String(startYear + 1).slice(-2)}`
})()

const TABS = [
  { key: 'gstr1', label: 'GSTR-1' },
  { key: 'gstr3b', label: 'GSTR-3B' },
  { key: 'gstr9', label: 'GSTR-9' },
  { key: 'gstr4', label: 'GSTR-4' },
]

export default function GSTReturns() {
  const { activeCompanyId } = useCompany()
  const [tab, setTab] = useState('gstr1')
  const [period, setPeriod] = useState(currentPeriod)
  const [fy, setFy] = useState(currentFY)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const fetchReturn = async () => {
    setLoading(true)
    setError('')
    setData(null)
    try {
      let result
      if (tab === 'gstr1') result = await gstReturnsApi.gstr1(period)
      else if (tab === 'gstr3b') result = await gstReturnsApi.gstr3b(period)
      else if (tab === 'gstr9') result = await gstReturnsApi.gstr9(fy)
      else result = await gstReturnsApi.gstr4(fy)
      setData(result)
    } catch (err) {
      setError(err.detail || `${tab.toUpperCase()} is not available yet.`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <RequireActiveCompany activeCompanyId={activeCompanyId}>
      <PageHeader title="GST Returns" subtitle="Local summaries only. Unverified ITC excluded; not ready for filing." />

      <div className="flex gap-2 mb-6 flex-wrap">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => {
              setTab(t.key)
              setData(null)
              setError('')
            }}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
              tab === t.key ? 'bg-ink text-lime' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <Card className="mb-6">
        <div className="flex items-end gap-4 flex-wrap">
          {tab === 'gstr9' || tab === 'gstr4' ? (
            <div>
              <label className="label">Financial year</label>
              <input className="input w-40" placeholder="2026-27" value={fy} onChange={(e) => setFy(e.target.value)} />
            </div>
          ) : (
            <div>
              <label className="label">Period</label>
              <input type="month" className="input w-48" value={period} onChange={(e) => setPeriod(e.target.value)} />
            </div>
          )}
          <button className="btn-primary" onClick={fetchReturn} disabled={loading}>
            {loading ? 'Loading…' : 'Generate summary'}
          </button>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}
      {loading && <Spinner />}

      {data && !loading && (
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">{data.return_type} summary</h2>
            {'is_filing_ready' in data && (
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${data.is_filing_ready ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-800'}`}>
                {data.is_filing_ready ? 'Filing ready' : 'Summary only — not GSTN-submitted'}
              </span>
            )}
          </div>
          <div className="vw-links"><button onClick={()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=data.return_type+'-summary.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}}>Download summary JSON</button></div><p className="text-sm mb-4">For review only. Commercial credits and refunds do not adjust GST figures. Reconcile them before filing.</p>{data.registers ? <div><p className="mb-3 text-sm">{data.review}</p>
            {data.registers.map(r=><p key={r.direction} className="border-t py-2 text-sm capitalize">{r.direction} · {r.invoice_count} invoices · Taxable ₹{plainAmount(r.taxable_value)} · Gross ₹{plainAmount(r.gross_value)}</p>)}
            {!data.registers.length && <p>No active invoices for this financial year.</p>}</div> : <pre className="bg-slate-50 rounded-lg p-4 text-xs overflow-x-auto text-slate-700">{JSON.stringify(data, null, 2)}</pre>}
        </Card>
      )}
    </RequireActiveCompany>
  )
}
