import FilePicker from '../../components/ui/FilePicker'
import { useNavigate } from 'react-router-dom'
import { BillHistory } from './PrivateBills'
import { useRef, useState } from 'react'
import { useCompany } from '../../context/CompanyContext'
import { ocrApi } from '../../api/modules'
import { PageHeader, Card, RequireActiveCompany, ErrorBanner, Spinner } from '../../components/ui/Primitives'

export default function OCRUpload() {
  const {activeCompanyId: company} = useCompany()
  return <Scanner key={company}/>
}

function Scanner() {
  const navigate = useNavigate()
  const { activeCompanyId } = useCompany()
  const fileRef = useRef(null)
  const [preview, setPreview] = useState(null)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleFile = (file) => {
    if (!file) return
    setPreview(URL.createObjectURL(file))
    setResult(null)
    setError('')
  }

  const handleExtract = async () => {
    const file = fileRef.current?.files?.[0]
    if (!file) return
    setLoading(true)
    setError('')
    try {
      const data = await ocrApi.extract(file)
      setResult(data)
    } catch (err) {
      setError(err.detail || 'OCR extraction failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <RequireActiveCompany activeCompanyId={activeCompanyId}>
      <PageHeader title="Bill Scanner (OCR)" subtitle="Upload a photo of a bill to pre-fill GSTIN, date and barcode data. Always review before saving." />

      <Card className="mb-6">
        <FilePicker
          ref={fileRef}
          
          accept="image/png,image/jpeg"
          onChange={(e) => handleFile(e.target.files?.[0])}
          
        />
        {preview && <img src={preview} alt="Bill preview" className="max-h-64 rounded-lg border border-slate-200 mb-4" />}
        <button className="btn-primary" onClick={handleExtract} disabled={!preview || loading}>
          {loading ? 'Extracting…' : 'Extract data'}
        </button>
      </Card>

      {error && <ErrorBanner message={error} />}
      {loading && <Spinner />}

      {result && (
        <Card>
          <h2 className="font-semibold text-slate-900 mb-4">Extracted data</h2>
          <p className="text-xs text-slate-400 mb-4">{result.confidence_note}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">GSTIN candidates</p>
              {result.gstin_candidates.length ? (
                result.gstin_candidates.map((g) => (
                  <p key={g} className="font-mono text-sm text-slate-800">
                    {g}
                  </p>
                ))
              ) : (
                <p className="text-sm text-slate-400">None found</p>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Date candidates</p>
              {result.date_candidates.length ? (
                result.date_candidates.map((d) => (
                  <p key={d} className="text-sm text-slate-800">
                    {d}
                  </p>
                ))
              ) : (
                <p className="text-sm text-slate-400">None found</p>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Barcode</p>
              <p className="text-sm text-slate-800">{result.barcode_value || 'Not detected'}</p>
            </div>
          </div>
          <button className="btn-primary mb-4" onClick={() => navigate("/invoices/new", {state: {direction: "purchase", billId: result.bill_id, gstin: result.gstin_candidates.length === 1 ? result.gstin_candidates[0] : ""}})}>Create purchase invoice – review details</button>
          <details>
            <summary className="text-xs font-semibold text-slate-500 cursor-pointer">Raw OCR text</summary>
            <pre className="bg-slate-50 rounded-lg p-4 text-xs mt-2 whitespace-pre-wrap text-slate-700">{result.raw_text}</pre>
          </details>
        </Card>
      )}
      <BillHistory updated={result?.bill_id}/>
    </RequireActiveCompany>
  )
}
