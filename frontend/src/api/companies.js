import { api } from './client'

export const companiesApi = {
  list: (search) => api.get(`/companies${search ? `?search=${encodeURIComponent(search)}` : ''}`, { useCompany: false }),
  get: (id) => api.get(`/companies/${id}`, { useCompany: false }),
  create: (payload) => api.post('/companies', payload, { useCompany: false }),
  update: (id, payload) => api.patch(`/companies/${id}`, payload, { useCompany: false }),
  remove: (id) => api.delete(`/companies/${id}`, { useCompany: false }),
}
