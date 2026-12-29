import { plainAmount } from "../../business/amount";
import Skeleton from "../../components/ui/Skeleton";
import { useEffect, useState } from 'react'
import { useCompany } from '../../context/CompanyContext'
import { reportsApi } from '../../api/modules'
import { PageHeader, Card, RequireActiveCompany, ErrorBanner,  } from '../../components/ui/Primitives'

export default function Reports() {
  const { activeCompanyId } = useCompany()
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (!activeCompanyId) return
    setLoading(true)
    reportsApi
      .summary()
      .then(setSummary)
      .catch((err) => setError(err.detail || 'Failed to load reports'))
      .finally(() => setLoading(false))
  }, [activeCompanyId])

  const handleExport = async () => {
    setExporting(true)
    try {
      const blob = await reportsApi.exportCsv()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'vari_works_report.csv'
      a.click()
      URL.revokeObjectURL(url)
    } finally {
      setExporting(false)
    }
  }

  return (
    <RequireActiveCompany activeCompanyId={activeCompanyId}>
      <PageHeader
        title="Reports"
        subtitle="Sales/purchase trends and tax distribution across your invoice history."
        action={
          <button className="btn-primary" onClick={handleExport} disabled={exporting}>
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        }
      />

      {error && <ErrorBanner message={error} />}
      {loading ? (
        <Skeleton variant="report" />
      ) : (
        summary && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <Card>
                <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Total invoices</p>
                <p className="text-xl font-bold text-slate-900">{summary.total_invoices}</p>
              </Card>
              <Card>
                <p className="text-xs font-semibold uppercase text-slate-500 mb-1">CGST</p>
                <p className="text-xl font-bold text-slate-900">₹{plainAmount(summary.tax_distribution.cgst)}</p>
              </Card>
              <Card>
                <p className="text-xs font-semibold uppercase text-slate-500 mb-1">SGST</p>
                <p className="text-xl font-bold text-slate-900">₹{plainAmount(summary.tax_distribution.sgst)}</p>
              </Card>
              <Card>
                <p className="text-xs font-semibold uppercase text-slate-500 mb-1">IGST</p>
                <p className="text-xl font-bold text-slate-900">₹{plainAmount(summary.tax_distribution.igst)}</p>
              </Card>
            </div>

            <Card>
              <h2 className="font-semibold text-slate-900 mb-4">Monthly sales vs purchases</h2>
              {summary.monthly_sales_vs_purchases.length ? (
                <div className="space-y-3">
                  {summary.monthly_sales_vs_purchases.map((m) => (
                    <div key={m.month} className="flex items-center gap-3 text-sm">
                      <span className="w-20 text-slate-500 font-medium">{m.month}</span>
                      <div className="flex-1 flex gap-1 h-4">
                        <div className="rounded-full bg-brand-600" style={{ width: `${Math.min(m.sales / 10, 100)}%` }} />
                        <div className="rounded-full bg-brand-200" style={{ width: `${Math.min(m.purchases / 10, 100)}%` }} />
                      </div>
                      <span className="text-xs text-slate-400 w-40 text-right">
                        S ₹{m.sales.toFixed(0)} / P ₹{m.purchases.toFixed(0)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-400">No invoice data yet.</p>
              )}
            </Card>
          </div>
        )
      )}
    </RequireActiveCompany>
  )
}
