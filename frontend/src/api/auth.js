import { api, setTokens, clearTokens } from './client'

export const authApi = {
  async register({ email, password, full_name, phone_number }) {
    return api.post('/auth/register', { email, password, full_name, phone_number }, { useCompany: false })
  },
  async login({ email, password, remember = false }, adminOnly = false) {
    const data = await api.post(adminOnly ? '/auth/admin-login' : '/auth/login', { email, password }, { useCompany: false })
    setTokens(data,remember)
    return data
  },
  async me() {
    return api.get('/auth/me', { useCompany: false })
  },
  logout() {
    clearTokens()
  },
}
