import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { companiesApi } from '../api/companies'
import { getActiveCompanyId, setActiveCompanyId } from '../api/client'
import { useAuth } from './AuthContext'

const CompanyContext = createContext(null)

export function CompanyProvider({ children }) {
  const { user } = useAuth()
  const [companies, setCompanies] = useState([])
  const [activeCompanyId, setActiveCompanyIdState] = useState(getActiveCompanyId())
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)

  const loadCompanies = useCallback(async () => {
    if (!user) {
      setCompanies([])
      setLoading(false)
      return
    }
    setFailed(false)
    setLoading(true)
    try {
      const list = await companiesApi.list()
      setCompanies(list)
      const current = getActiveCompanyId()
      const available = list.filter(company => company.is_active)
      if (!available.some(company => company.id === current)) selectCompany(available[0]?.id || null)
      setReady(true)
    } catch {
      setFailed(true)
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user])

  useEffect(() => {
    loadCompanies()
  }, [loadCompanies])

  const selectCompany = (id) => {
    setActiveCompanyId(id)
    setActiveCompanyIdState(id)
  }

  const activeCompany = companies.find((c) => c.id === activeCompanyId) || null

  if (failed) return <div className="p-6">Could not load companies. <button className="btn-primary" onClick={loadCompanies}>Retry</button></div>
  if (!ready) return <div className="p-6" role="status">Loading companies…</div>
  return (
    <CompanyContext.Provider key={activeCompanyId} value={{ companies, activeCompany, activeCompanyId, selectCompany, loading, refreshCompanies: loadCompanies }}>
      {children}
    </CompanyContext.Provider>
  )
}

export function useCompany() {
  const ctx = useContext(CompanyContext)
  if (!ctx) throw new Error('useCompany must be used within CompanyProvider')
  return ctx
}
