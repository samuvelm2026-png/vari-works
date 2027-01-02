import { API_BASE_URL, getActiveCompanyId, getRefreshToken, setActiveCompanyId, setTokens, ACCOUNTS } from './client'

// Only inactive sessions are parked. Never retain form credentials.
function read() {
  return JSON.parse(sessionStorage.getItem(ACCOUNTS) || '[]')
}
export function otherAccounts() {
  return read().map(({id, email, company}) => ({id, email, company}))
}
export function forgetAccount(id) {
  sessionStorage.setItem(ACCOUNTS, JSON.stringify(read().filter(a => a.id !== id)))
}

export async function changeAccount(current, company, {id, email, password}, signal) {
  const previous = getRefreshToken()
  const target = id && read().find(a => a.id === id)
  if (id && !target) throw new Error('Sign in to this account again.')
  // Check both endpoints without changing the current API client or its refresh flow.
  const response = await fetch(API_BASE_URL + (target ? '/auth/refresh' : '/auth/login'), {
    method: 'POST', signal, headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(target ? {refresh_token: target.refresh} : {email: email.trim(), password})
  })
  if (!response.ok) {
    if (target && [401,403].includes(response.status)) {
      forgetAccount(id)
      throw new Error('Session expired. Add this account again.')
    }
    throw new Error(response.status === 401 ? 'Incorrect email or password.' : 'Unable to sign in. Please try again.')
  }
  const tokens = await response.json()
  const profile = await fetch(API_BASE_URL + '/auth/me', {
    signal, headers: {Authorization: 'Bearer ' + tokens.access_token}
  })
  if (!profile.ok) throw new Error('Account unavailable.')
  const user = await profile.json()
  if (user.id === current.id) throw new Error('You are already using this account.')
  if (signal.aborted || !previous || previous !== getRefreshToken() || (id && id !== user.id))
    throw new Error('Session changed. Try again.')
  const saved = read().filter(a => a.id !== current.id && a.id !== user.id)
  saved.push({id: current.id, email: current.email, refresh: previous,
    companyId: getActiveCompanyId(), company: company?.legal_name})
  const old = read().find(a => a.id === user.id)
  sessionStorage.setItem(ACCOUNTS, JSON.stringify(saved))
  setTokens(tokens, false, true)
  setActiveCompanyId(old?.companyId || null)
  return user
}
