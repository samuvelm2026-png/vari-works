import { api } from './client'

export const invoicesApi = {
  list: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v))
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return api.get(`/invoices${suffix}`)
  },
  get: (id) => api.get(`/invoices/${id}`),
  create: (payload) => api.post('/invoices', payload),
  cancel: (id) => api.post(`/invoices/${id}/cancel`),
  duplicate: (id) => api.post(`/invoices/${id}/duplicate`),
}
