import Skeleton from "../../components/ui/Skeleton";
import SearchField from '../../components/ui/SearchField'
import { useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { useCompany } from '../../context/CompanyContext'
import { companiesApi } from '../../api/companies'
import { PageHeader, Card, Table, Badge, ErrorBanner,  } from '../../components/ui/Primitives'

import { GST_STATES, INDUSTRIES, CUSTOM } from '../../components/ui/formOptions'

const emptyForm = { legal_name: '', trade_name: '', gstin: '', pan: '', state_code: '', address_line1: '', address_line2: '', city: '', pincode: '', default_industry: '' }

export default function CompanyList() {
  const { companies, loading, refreshCompanies, selectCompany, activeCompanyId } = useCompany()
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [customIndustry, setCustomIndustry] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const startCreate = () => {
    setForm(emptyForm)
    setCustomIndustry('')
    setEditingId(null)
    setShowForm(true)
    setError('')
  }

  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    if (!location.state?.createCompany) return
    startCreate()
    navigate('/companies', { replace: true, state: null })
  }, [location.state, navigate])

  const startEdit = (company) => {
    setForm({
      legal_name: company.legal_name,
      trade_name: company.trade_name || '',
      gstin: company.gstin,
      pan: company.pan,
      state_code: company.state_code,
      address_line1: company.address_line1 || '',
      address_line2: company.address_line2 || '',
      city: company.city || '',
      pincode: company.pincode || '',
      default_industry: company.default_industry && !INDUSTRIES.includes(company.default_industry) ? CUSTOM : company.default_industry || '',
    })
    setCustomIndustry(company.default_industry || '')
    setEditingId(company.id)
    setShowForm(true)
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!GST_STATES[form.state_code] || form.gstin.slice(0, 2) !== form.state_code) { setError('State must match GSTIN.'); return }
    const industry = form.default_industry === CUSTOM ? customIndustry.trim() : form.default_industry
    if (form.default_industry === CUSTOM && !industry) { setError('Enter your industry name.'); return }
    const payload = { ...form, default_industry: industry || null }
    setSubmitting(true)
    setError('')
    try {
      if (editingId) {
        const { gstin, pan, state_code, ...updatable } = payload
        await companiesApi.update(editingId, updatable)
      } else {
        await companiesApi.create(payload)
      }
      setShowForm(false)
      await refreshCompanies()
    } catch (err) {
      setError(err.detail || 'Could not save company')
    } finally {
      setSubmitting(false)
    }
  }

  const [query, setQuery] = useState('')
  const [changing, setChanging] = useState(null)
  const [statusError, setStatusError] = useState('')
  const term = query.trim().replace(/^#/, '').toLowerCase()
  const visible = companies.filter(company =>
    [company.legal_name, company.trade_name, company.gstin].some(value => value?.toLowerCase().includes(term)))
  async function toggleCompany(company) {
    const action = company.is_active ? 'Deactivate' : 'Activate'
    if (!window.confirm(action + ' ' + company.legal_name + ' (' + company.gstin + ')?')) return
    setChanging(company.id)
    setStatusError('')
    try {
      await companiesApi.update(company.id, { is_active: !company.is_active })
      await refreshCompanies()
    } catch (err) {
      setStatusError(err.message || 'Could not change company status.')
    } finally {
      setChanging(null)
    }
  }

  return (
    <div>
      <PageHeader
        title="Companies"
        subtitle="Manage the businesses you file GST returns for."
      />

      {showForm && (
        <Card className="mb-6">
          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <ErrorBanner message={error} />
            <div>
              <label className="label">Legal name</label>
              <input required className="input" value={form.legal_name} onChange={(e) => setForm({ ...form, legal_name: e.target.value })} />
            </div>
            <div>
              <label className="label">Trade name</label>
              <input className="input" value={form.trade_name} onChange={(e) => setForm({ ...form, trade_name: e.target.value })} />
            </div>
            <div>
              <label className="label">GSTIN</label>
              <input
                required
                disabled={!!editingId}
                maxLength={15}
                className="input uppercase disabled:bg-slate-50"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase(), state_code: GST_STATES[e.target.value.slice(0, 2)] ? e.target.value.slice(0, 2) : form.state_code })}
              />
            </div>
            <div>
              <label className="label">PAN</label>
              <input
                required
                disabled={!!editingId}
                maxLength={10}
                className="input uppercase disabled:bg-slate-50"
                value={form.pan}
                onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
              />
            </div>
            <div>
              <label className="label">State / Union Territory</label>
              <select required disabled={!!editingId} className="input" value={form.state_code} onChange={e => setForm({...form, state_code: e.target.value})}>
                <option value="">Select state</option>
                {Object.entries(GST_STATES).map(([code,name]) => <option key={code} value={code}>{name} ({code})</option>)}
              </select>
            </div>
            <div>
              <label className="label">City</label>
              <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div>
              <label className="label">Pincode</label>
              <input maxLength={6} pattern="[0-9]{6}" className="input" value={form.pincode} onChange={(e) => setForm({ ...form, pincode: e.target.value })} />
            </div>
            <div className="sm:col-span-2">
              <label className="label">Business address</label>
              <input className="input" maxLength={255} placeholder="Address line 1" value={form.address_line1} onChange={e => setForm({...form,address_line1:e.target.value})}/>
              <input className="input mt-2" maxLength={255} placeholder="Address line 2" value={form.address_line2} onChange={e => setForm({...form,address_line2:e.target.value})}/>
            </div>
            <div className="sm:col-span-2">
              <label className="label">Default industry</label>
              <select className="input" value={form.default_industry} onChange={(e) => setForm({ ...form, default_industry: e.target.value })}>
                <option value="">Select industry</option>
                {INDUSTRIES.map((i) => (
                  <option key={i} value={i}>
                    {i.replace(/_/g, ' ')}
                  </option>
                ))}
                <option value={CUSTOM}>Other / Add custom industry</option>
              </select>
              {form.default_industry === CUSTOM && <input required maxLength={50} className="input mt-2" placeholder="Enter your own industry" value={customIndustry} onChange={e => setCustomIndustry(e.target.value)}/>}
            </div>
            <div className="sm:col-span-2 flex gap-3">
              <button type="submit" aria-busy={submitting} disabled={submitting} className="btn-primary">
                {submitting ? 'Saving…' : editingId ? 'Save changes' : 'Create company'}
              </button>
              <button type="button" className="btn-secondary" onClick={() => setShowForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        </Card>
      )}

      <Card className="company-directory">
        <div className="directory-toolbar">
          <div><h2>Company directory</h2><p>Select a company to work on its invoices and GST returns.</p></div>
          <div className="company-actions">
            <SearchField label="Search companies" placeholder="Company name or GSTIN" value={query} onChange={setQuery}/>
            <button className="btn-primary" onClick={startCreate}>+ Add company</button>
          </div>
        </div>
        <ErrorBanner message={statusError}/>
        {loading ? (
          <Skeleton variant="list" />
        ) : (
          <Table
            columns={['Name', 'GSTIN', 'State', 'Status', 'Workspace', 'Actions']}
            rows={visible}
            emptyText={query ? "No matching companies" : "No companies added yet"}
            renderRow={(c) => (
              <tr key={c.id} className="text-slate-700">
                <td className="px-5 py-3 font-medium text-slate-900">{c.legal_name}</td>
                <td className="px-5 py-3 tabular-nums">{c.gstin}</td>
                <td className="px-5 py-3">{GST_STATES[c.state_code] || c.state_code}</td>
                <td className="px-5 py-3">
                  <button type="button" role="switch" aria-checked={c.is_active}
                    aria-label={'Active status for ' + c.legal_name} disabled={changing !== null}
                    className="company-switch" onClick={() => toggleCompany(c)}>
                    <span aria-hidden="true"/>{c.is_active ? 'Active' : 'Inactive'}
                  </button>
                </td>
                <td className="px-5 py-3">
                  {c.id === activeCompanyId ? (
                    <Badge tone="lime">Selected</Badge>
                  ) : (
                    <button disabled={!c.is_active} className="table-action disabled:opacity-40" onClick={() => selectCompany(c.id)}>
                      Select
                    </button>
                  )}
                </td>
                <td className="px-5 py-3 text-right whitespace-nowrap">
                  <button className="text-xs font-semibold text-slate-500 hover:text-ink mr-3" onClick={() => startEdit(c)}>
                    Edit
                  </button>

                </td>
              </tr>
            )}
          />
        )}
      </Card>
    </div>
  )
}
