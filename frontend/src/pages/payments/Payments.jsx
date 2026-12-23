import { useState } from 'react'
import { useCompany } from '../../context/CompanyContext'
import { paymentsApi } from '../../api/modules'
import { PageHeader, Card, RequireActiveCompany, ErrorBanner, Spinner } from '../../components/ui/Primitives'

const currentPeriod = new Date().toISOString().slice(0, 7)

export default function Payments() {
  const { activeCompanyId } = useCompany()
  const [period, setPeriod] = useState(currentPeriod)
  const [liability, setLiability] = useState(null)
  const [challan, setChallan] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [cpinMsg, setCpinMsg] = useState('')

  const loadLiability = async () => {
    setLoading(true)
    setError('')
    setChallan(null)
    setCpinMsg('')
    try {
      const data = await paymentsApi.liability(period)
      setLiability(data)
    } catch (err) {
      setError(err.detail || 'Failed to calculate liability')
    } finally {
      setLoading(false)
    }
  }

  const handleCreateChallan = async () => {
    setError('')
    try {
      const c = await paymentsApi.createChallan(period)
      setChallan(c)
    } catch (err) {
      setError(err.detail || 'Failed to create challan')
    }
  }

  const handleGenerateCpin = async () => {
    if (!challan) return
    setCpinMsg('')
    try {
      const updated = await paymentsApi.generateCpin(challan.id)
      setChallan(updated)
    } catch (err) {
      setCpinMsg(err.detail || 'CPIN generation is not available yet — requires the GSTN payment gateway to be configured on the backend.')
    }
  }

  return (
    <RequireActiveCompany activeCompanyId={activeCompanyId}>
      <PageHeader title="Payments" subtitle="Local estimate before verified ITC and government ledger adjustments. Draft only; do not use as final payment advice." />

      <Card className="mb-6">
        <div className="flex items-end gap-4 flex-wrap">
          <div>
            <label className="label">Period</label>
            <input type="month" className="input w-48" value={period} onChange={(e) => setPeriod(e.target.value)} />
          </div>
          <button className="btn-primary" onClick={loadLiability} disabled={loading}>
            {loading ? 'Calculating…' : 'Calculate liability'}
          </button>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}
      {loading && <Spinner />}

      {liability && !loading && (
        <Card className="mb-6">
          <h2 className="font-semibold text-slate-900 mb-4">Liability for {liability.period}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Output liability</p>
              <p className="text-lg font-bold text-slate-900">₹{Number(liability.output_liability).toFixed(2)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">ITC offset</p>
              <p className="text-lg font-bold text-slate-900">₹{Number(liability.itc_offset).toFixed(2)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Estimated liability before verified credits</p>
              <p className="text-lg font-bold text-ink">₹{Number(liability.net_cash_payable).toFixed(2)}</p>
            </div>
          </div>
          {!challan && (
            <button className="btn-primary" onClick={handleCreateChallan}>
              Create draft challan
            </button>
          )}
        </Card>
      )}

      {challan && (
        <Card>
          <h2 className="font-semibold text-slate-900 mb-4">Challan</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4 text-sm">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Status</p>
              <p className="font-semibold text-slate-800 capitalize">{challan.status}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Draft estimated liability</p>
              <p className="font-semibold text-slate-800">₹{Number(challan.net_cash_payable).toFixed(2)}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">CPIN</p>
              <p className="font-semibold text-slate-800">{challan.cpin || '— not generated —'}</p>
            </div>
          </div>
          {!challan.cpin && (
            <button className="btn-secondary" onClick={handleGenerateCpin}>
              Generate CPIN
            </button>
          )}
          {cpinMsg && <p className="text-sm text-slate-600 mt-3">{cpinMsg}</p>}
        </Card>
      )}
    </RequireActiveCompany>
  )
}
