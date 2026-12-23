import Skeleton from "../../components/ui/Skeleton";
import { useEffect, useState } from 'react'
import { useCompany } from '../../context/CompanyContext'
import { einvoiceApi } from '../../api/modules'
import { PageHeader, Card, Table, RequireActiveCompany, ErrorBanner,  } from '../../components/ui/Primitives'

export default function EInvoice() {
  const { activeCompanyId } = useCompany()
  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [messages, setMessages] = useState({})

  useEffect(() => {
    if (!activeCompanyId) return
    setLoading(true)
    einvoiceApi
      .eligible()
      .then(setInvoices)
      .catch((err) => setError(err.detail || 'Failed to load eligible invoices'))
      .finally(() => setLoading(false))
  }, [activeCompanyId])

  const setMsg = (id, text) => setMessages((prev) => ({ ...prev, [id]: text }))

  const handleIrn = async (id) => {
    setMsg(id, '')
    try {
      const res = await einvoiceApi.generateIrn(id)
      setMsg(id, `IRN: ${res.irn}`)
    } catch (err) {
      setMsg(id, err.detail || 'IRN generation not available yet — needs IRP/NIC credentials on the backend.')
    }
  }

  const handleEwb = async (id) => {
    setMsg(id, '')
    try {
      const res = await einvoiceApi.generateEwb(id)
      setMsg(id, `E-way bill: ${res.ewb_number}`)
    } catch (err) {
      setMsg(id, err.detail || 'E-way bill generation not available yet — generate the IRN first, then needs IRP/NIC credentials configured.')
    }
  }

  return (
    <RequireActiveCompany activeCompanyId={activeCompanyId}>
      <PageHeader title="E-Invoice / E-Way Bill" subtitle="Generate IRNs and e-way bills for eligible invoices via the NIC IRP." />

      {error && <ErrorBanner message={error} />}
      <Card>
        {loading ? (
          <Skeleton variant="list" />
        ) : (
          <Table
            columns={['Invoice #', 'Party GSTIN', 'Amount', 'Actions']}
            rows={invoices}
            emptyText="No eligible invoices"
            renderRow={(inv) => (
              <tr key={inv.id} className="text-slate-700 align-top">
                <td className="px-5 py-3 font-mono text-xs">{inv.invoice_number}</td>
                <td className="px-5 py-3 font-mono text-xs">{inv.party_gstin || '—'}</td>
                <td className="px-5 py-3">₹{Number(inv.grand_total).toFixed(2)}</td>
                <td className="px-5 py-3">
                  <div className="flex gap-2 mb-1">
                    <button className="text-xs font-semibold text-slate-500 hover:text-ink" onClick={() => handleIrn(inv.id)}>
                      Generate IRN
                    </button>
                    <button className="text-xs font-semibold text-slate-500 hover:text-ink" onClick={() => handleEwb(inv.id)}>
                      Generate E-Way Bill
                    </button>
                  </div>
                  {messages[inv.id] && <p className="text-xs text-slate-500">{messages[inv.id]}</p>}
                </td>
              </tr>
            )}
          />
        )}
      </Card>
    </RequireActiveCompany>
  )
}
