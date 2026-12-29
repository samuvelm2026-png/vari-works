import { plainAmount } from "../../business/amount";
import Skeleton from "../../components/ui/Skeleton";
import { useEffect, useState } from 'react'
import { useCompany } from '../../context/CompanyContext'
import { complianceApi } from '../../api/modules'
import { PageHeader, Card, Badge, RequireActiveCompany, ErrorBanner,  } from '../../components/ui/Primitives'

const RISK_TONE = { overdue: 'red', high: 'yellow', medium: 'yellow', normal: 'green' }

export default function ComplianceCalendar() {
  const { activeCompanyId } = useCompany()
  const [calendar, setCalendar] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lateFee, setLateFee] = useState(null)
  const [feeForm, setFeeForm] = useState({ return_type: 'GSTR-3B', days_late: 5, has_tax_liability: true })

  useEffect(() => {
    if (!activeCompanyId) return
    setLoading(true)
    complianceApi
      .calendar()
      .then(setCalendar)
      .catch((err) => setError(err.detail || 'Failed to load compliance calendar'))
      .finally(() => setLoading(false))
  }, [activeCompanyId])

  const calcLateFee = async () => {
    const res = await complianceApi.lateFee(feeForm.return_type, feeForm.days_late, feeForm.has_tax_liability)
    setLateFee(res)
  }

  return (
    <RequireActiveCompany activeCompanyId={activeCompanyId}>
      <PageHeader title="Compliance Calendar" subtitle="Upcoming GST filing deadlines and a late-fee estimator." />

      {error && <ErrorBanner message={error} />}
      <Card className="mb-6">
        <h2 className="font-semibold text-slate-900 mb-4">Upcoming deadlines</h2>
        {loading ? (
          <Skeleton variant="list" />
        ) : (
          <div className="space-y-3">
            {calendar?.deadlines?.map((d) => (
              <div key={d.return_type} className="flex items-center justify-between border-b border-slate-100 pb-3 last:border-0 last:pb-0">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{d.return_type}</p>
                  <p className="text-xs text-slate-500">Period {d.period} · due {d.due_date}</p>
                </div>
                <Badge tone={RISK_TONE[d.risk] || 'slate'}>{d.risk}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="font-semibold text-slate-900 mb-4">Late fee estimator</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end">
          <div>
            <label className="label">Return type</label>
            <select className="input" value={feeForm.return_type} onChange={(e) => setFeeForm({ ...feeForm, return_type: e.target.value })}>
              <option>GSTR-1</option>
              <option>GSTR-3B</option>
              <option>GSTR-9</option>
            </select>
          </div>
          <div>
            <label className="label">Days late</label>
            <input type="number" min="0" className="input" value={feeForm.days_late} onChange={(e) => setFeeForm({ ...feeForm, days_late: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={feeForm.has_tax_liability} onChange={(e) => setFeeForm({ ...feeForm, has_tax_liability: e.target.checked })} />
            Has tax liability
          </label>
          <button className="btn-primary" onClick={calcLateFee}>
            Estimate
          </button>
        </div>
        {lateFee && (
          <p className="text-sm text-slate-600 mt-4">
            Estimated late fee: <span className="font-bold text-slate-900">₹{plainAmount(lateFee.estimated_late_fee)}</span> — {lateFee.note}
          </p>
        )}
      </Card>
    </RequireActiveCompany>
  )
}
