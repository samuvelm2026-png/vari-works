import FilePicker from '../../components/ui/FilePicker'
import { useRef, useState } from 'react'
import { useCompany } from '../../context/CompanyContext'
import { bulkUploadApi } from '../../api/modules'
import { PageHeader, Card, RequireActiveCompany, ErrorBanner, Spinner } from '../../components/ui/Primitives'

export default function BulkUpload() {
  const { activeCompanyId } = useCompany()
  const fileRef = useRef(null)
  const [validation, setValidation] = useState(null)
  const [importResult, setImportResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleDownloadTemplate = async () => {
    const blob = await bulkUploadApi.downloadTemplate()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'vari_bulk_invoice_template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleValidate = async () => {
    const file = fileRef.current?.files?.[0]
    if (!file) return
    setLoading(true)
    setError('')
    setImportResult(null)
    try {
      const result = await bulkUploadApi.validate(file)
      setValidation(result)
    } catch (err) {
      setError(err.detail || 'Validation failed')
    } finally {
      setLoading(false)
    }
  }

  const handleImport = async () => {
    const file = fileRef.current?.files?.[0]
    if (!file) return
    setLoading(true)
    setError('')
    try {
      const result = await bulkUploadApi.importFile(file)
      setImportResult(result)
      setValidation(null)
    } catch (err) {
      setError(err.body?.detail?.message || err.detail || 'Import failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <RequireActiveCompany activeCompanyId={activeCompanyId}>
      <PageHeader title="Bulk Upload" subtitle="Import many invoices at once from a CSV file." />

      <Card className="mb-6">
        <button className="btn-secondary mb-4" onClick={handleDownloadTemplate}>
          Download CSV template
        </button>
        <FilePicker ref={fileRef}  accept=".csv"  onChange={() => { setValidation(null); setImportResult(null); setError('') }} />
        <div className="flex gap-3">
          <button className="btn-secondary" onClick={handleValidate} disabled={loading}>
            {loading ? 'Checking…' : 'Validate'}
          </button>
          <button className="btn-primary" onClick={handleImport} disabled={loading}>
            {loading ? 'Importing…' : 'Import'}
          </button>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}
      {loading && <Spinner />}

      {validation && !loading && (
        <Card className="mb-6">
          <h2 className="font-semibold text-slate-900 mb-3">Validation report</h2>
          <p className="text-sm text-slate-600 mb-3">
            {validation.valid_row_count} of {validation.total_rows} rows valid.{' '}
            {validation.is_clean ? 'Ready to import.' : 'Fix the errors below before importing.'}
          </p>
          {validation.errors.length > 0 && (
            <ul className="text-xs text-red-brand space-y-1 mb-3">
              {validation.errors.map((e, i) => (
                <li key={i}>
                  Row {e.row}, {e.field}: {e.message}
                </li>
              ))}
            </ul>
          )}
          {validation.duplicate_row_numbers.length > 0 && (
            <p className="text-xs text-yellow-700">Duplicate rows: {validation.duplicate_row_numbers.join(', ')}</p>
          )}
        </Card>
      )}

      {importResult && (
        <Card>
          <h2 className="font-semibold text-slate-900 mb-2">Import complete</h2>
          <p className="text-sm text-slate-600">{importResult.imported_count} invoices created.</p>
        </Card>
      )}
    </RequireActiveCompany>
  )
}
