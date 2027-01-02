import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { companiesApi } from '../api/companies'
import { getActiveCompanyId, setActiveCompanyId } from '../api/client'
import { useAuth } from './AuthContext'

const CompanyContext = createContext(null)

export function CompanyProvider({ children }) {
  const { user } = useAuth()
  const [companies, setCompanies] = useState([])
  const [activeCompanyId, setActiveCompanyIdState] = useState(getActiveCompanyId())
  const [loading, setLoading] = useState(true)

  const loadCompanies = useCallback(async () => {
    if (!user) {
      setCompanies([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const list = await companiesApi.list()
      setCompanies(list)
      const current = getActiveCompanyId()
      const available = list.filter(company => company.is_active)
      if (!available.some(company => company.id === current)) selectCompany(available[0]?.id || null)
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

  return (
    <CompanyContext.Provider value={{ companies, activeCompany, activeCompanyId, selectCompany, loading, refreshCompanies: loadCompanies }}>
      {children}
    </CompanyContext.Provider>
  )
}

export function useCompany() {
  const ctx = useContext(CompanyContext)
  if (!ctx) throw new Error('useCompany must be used within CompanyProvider')
  return ctx
}
