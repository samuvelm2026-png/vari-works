import { api, apiRequest } from './client'

export const gstReturnsApi = {
  gstr1: (period) => api.get(`/gst-returns/gstr1/${period}`),
  gstr3b: (period) => api.get(`/gst-returns/gstr3b/${period}`),
  gstr9: (fy) => api.get(`/gst-returns/gstr9/${fy}`),
  gstr4: (fy) => api.get(`/gst-returns/gstr4/${fy}`),
}

export const itcApi = {
  reconciliation: (period) => api.get(`/itc/reconciliation/${period}`),
  syncGstr2b: (period) => api.post(`/itc/sync-gstr2b/${period}`),
}

export const paymentsApi = {
  liability: (period) => api.get(`/payments/liability/${period}`),
  createChallan: (period) => api.post(`/payments/challan/${period}`),
  generateCpin: (challanId) => api.post(`/payments/challan/${challanId}/generate-cpin`),
}

export const einvoiceApi = {
  eligible: () => api.get('/einvoice/eligible'),
  generateIrn: (invoiceId) => api.post(`/einvoice/${invoiceId}/generate-irn`),
  generateEwb: (invoiceId) => api.post(`/einvoice/${invoiceId}/generate-ewb`),
}

export const ocrApi = {
  async extract(file) {
    const form = new FormData()
    form.append('file', file)
    return apiRequest('/ocr/extract', { method: 'POST', body: form, isForm: true })
  },
}

export const bulkUploadApi = {
  async downloadTemplate() {
    const res = await apiRequest('/bulk-upload/template', { method: 'GET', raw: true })
    return res.blob()
  },
  async validate(file) {
    const form = new FormData()
    form.append('file', file)
    return apiRequest('/bulk-upload/validate', { method: 'POST', body: form, isForm: true })
  },
  async importFile(file) {
    const form = new FormData()
    form.append('file', file)
    return apiRequest('/bulk-upload/import', { method: 'POST', body: form, isForm: true })
  },
}

export const complianceApi = {
  calendar: () => api.get('/compliance/calendar'),
  lateFee: (returnType, daysLate, hasTaxLiability = true) =>
    api.get(`/compliance/late-fee?return_type=${returnType}&days_late=${daysLate}&has_tax_liability=${hasTaxLiability}`),
}

export const reportsApi = {
  summary: () => api.get('/reports/summary'),
  async exportCsv() {
    const res = await apiRequest('/reports/export.csv', { method: 'GET', raw: true })
    return res.blob()
  },
}

export const auditApi = {
  logs: (limit = 50) => api.get(`/audit/logs?limit=${limit}`),
}
