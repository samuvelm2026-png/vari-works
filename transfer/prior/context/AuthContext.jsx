import { useNavigate } from 'react-router-dom'
import { useLayoutEffect, createContext, useContext, useEffect, useState, useCallback } from 'react'
import { authApi } from '../api/auth'
import { getAccessToken, clearTokens, setActiveCompanyId } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  const navigate = useNavigate()
  useLayoutEffect(() => {
    function expire() {
      setActiveCompanyId(null)
      setUser(null)
      navigate(window.location.pathname.startsWith('/admin') ? '/admin/login' : '/login', {replace:true})
    }
    window.addEventListener('vw:expired', expire)
    return () => window.removeEventListener('vw:expired', expire)
  }, [navigate])

  useEffect(() => {
    if (!loading) window.dispatchEvent(new Event('vw:ready'))
  }, [loading])

  const loadUser = useCallback(async () => {
    if (!getAccessToken()) {
      setUser(null)
      setLoading(false)
      return
    }
    try {
      const me = await authApi.me()
      setUser(me)
      return me
    } catch {
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadUser()
  }, [loadUser])

  const login = async (credentials, adminOnly = false) => {
    await authApi.login(credentials, adminOnly)
    const profile = await loadUser()
    if (!profile) throw new Error("Could not load your account. Please sign in again.")
    return profile
  }

  const activate = (profile) => {
    setUser(profile)
    navigate(profile.is_admin || profile.is_support ? '/admin' : '/', {replace:true})
  }

  const register = async (payload) => {
    await authApi.register(payload)
  }

  const logout = () => {
    clearTokens()
    setActiveCompanyId(null)
    setUser(null)
  }

  return (
    <AuthContext.Provider key={user?.id} value={{ activate, user, loading, login, register, logout, refreshUser: loadUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
