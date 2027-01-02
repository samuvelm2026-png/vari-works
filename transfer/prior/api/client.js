/**
 * Central API client. Every request:
 *  - attaches the JWT access token (if present)
 *  - attaches X-Company-Id for company-scoped endpoints
 *  - on 401, attempts a silent refresh once, then retries
 *  - on repeated 401, clears auth state and redirects to /login
 *
 * No endpoint path or base URL is hard-coded anywhere else in the app --
 * everything routes through this module.
 */
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api/v1'

const TOKEN_KEY = 'vari_access_token'
const REFRESH_KEY = 'vari_refresh_token'
const COMPANY_KEY = 'vari_active_company_id'

export const ACCOUNTS = 'vari_other_sessions'
let generation = 0
function tokenStore() {
  return sessionStorage.getItem(TOKEN_KEY) ? sessionStorage : localStorage
}
export function getAccessToken() { return tokenStore().getItem(TOKEN_KEY) }
export function getRefreshToken() { return tokenStore().getItem(REFRESH_KEY) }
export function setTokens({access_token,refresh_token}, remember, switching = false) {
  const store = remember === undefined ? tokenStore() : remember ? localStorage : sessionStorage
  if (remember !== undefined) clearTokens(switching)
  store.setItem(TOKEN_KEY, access_token)
  if (refresh_token) store.setItem(REFRESH_KEY,refresh_token)
}
export function clearTokens(switching = false) {
  generation++
  refreshPromise = null
  if (!switching) sessionStorage.removeItem(ACCOUNTS)
  sessionStorage.removeItem(COMPANY_KEY)
  for (const store of [sessionStorage,localStorage]) {
    store.removeItem(TOKEN_KEY)
    store.removeItem(REFRESH_KEY)
  }
}
export function getActiveCompanyId() {
  return sessionStorage.getItem(COMPANY_KEY)
}
export function setActiveCompanyId(id) {
  if (id) sessionStorage.setItem(COMPANY_KEY, id)
  else sessionStorage.removeItem(COMPANY_KEY)
}

class ApiError extends Error {
  constructor(status, detail, body) {
    super(typeof detail === 'string' ? detail : JSON.stringify(detail))
    this.status = status
    this.detail = detail
    this.body = body
  }
}

let refreshPromise = null

async function refreshAccessToken() {
  const start = generation
  const refresh_token = getRefreshToken()
  if (!refresh_token) throw new ApiError(401, 'No refresh token')

  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token }),
    })
      .then(async (res) => {
        if (!res.ok) throw new ApiError(res.status, 'Refresh failed')
        const data = await res.json()
        if (generation !== start || getRefreshToken() !== refresh_token) throw new Error("Session changed")
        setTokens(data)
        return data
      })
      .finally(() => {
        if (generation === start) refreshPromise = null
      })
  }
  return refreshPromise
}

/**
 * @param {string} path - path relative to API_BASE_URL, e.g. '/invoices'
 * @param {object} options - { method, body, headers, useCompany, isForm, raw }
 */
export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, headers = {}, useCompany = true, isForm = false, raw = false } = options

  const start = generation
  const companyId = useCompany ? getActiveCompanyId() : null
  const doFetch = async () => {
    if (generation !== start) throw new Error("Session changed")
    const finalHeaders = { ...headers }
    const token = getAccessToken()
    if (token) finalHeaders['Authorization'] = `Bearer ${token}`
    if (useCompany) {
      if (companyId) finalHeaders['X-Company-Id'] = companyId
    }
    if (!isForm && body !== undefined) finalHeaders['Content-Type'] = 'application/json'

    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: finalHeaders,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
    return res
  }

  let res = await doFetch()

  if (generation !== start) throw new Error("Session changed")
  if (res.status === 401 && getRefreshToken() && path !== '/auth/refresh' && path !== '/auth/login' && path !== '/auth/admin-login' && path !== '/auth/google') {
    try {
      await refreshAccessToken()
      res = await doFetch()
    } catch {
      if (generation !== start) throw new Error("Session changed")
      clearTokens()
      window.dispatchEvent(new Event('vw:expired'))
      throw new ApiError(401, 'Session expired')
    }
  }

  if (res.status === 204) return null

  if (raw) {
    if (!res.ok) throw new ApiError(res.status, 'Request failed')
    return res
  }

  const contentType = res.headers.get('content-type') || ''
  const data = contentType.includes('application/json') ? await res.json().catch(() => null) : await res.text()

  if (!res.ok) {
    const detail = data && data.detail ? data.detail : `Request failed (${res.status})`
    throw new ApiError(res.status, detail, data)
  }
  return data
}

export const api = {
  get: (path, opts) => apiRequest(path, { ...opts, method: 'GET' }),
  post: (path, body, opts) => apiRequest(path, { ...opts, method: 'POST', body }),
  patch: (path, body, opts) => apiRequest(path, { ...opts, method: 'PATCH', body }),
  delete: (path, opts) => apiRequest(path, { ...opts, method: 'DELETE' }),
}

export { ApiError, API_BASE_URL }
