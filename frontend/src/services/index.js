import api from './api';

export const authService = {
  register:      (data) => api.post('/auth/register', data),
  login:         (data) => api.post('/auth/login', data),
  googleLogin:   (idToken) => api.post('/auth/google', { id_token: idToken }),
  logout:        () => api.post('/auth/logout'),
  getMe:         () => api.get('/auth/me'),
  updateProfile: (data) => api.patch('/auth/profile', data),
};

export const customerService = {
  getAll:  (params) => api.get('/customers', { params }),
  getById: (id) => api.get(`/customers/${id}`),
  create:  (data) => api.post('/customers', data),
  update:  (id, data) => api.patch(`/customers/${id}`, data),
  delete:  (id) => api.delete(`/customers/${id}`),
};

export const productService = {
  getAll:        (params) => api.get('/products', { params }),
  getById:       (id) => api.get(`/products/${id}`),
  getCategories: () => api.get('/products/categories'),
  create:        (data) => api.post('/products', data),
  createBulk:    (products) => api.post('/products/bulk', { products }),
  update:        (id, data) => api.patch(`/products/${id}`, data),
  delete:        (id) => api.delete(`/products/${id}`),
};

export const invoiceService = {
  getAll:       (params) => api.get('/invoices', { params }),
  getById:      (id) => api.get(`/invoices/${id}`),
  create:       (data) => api.post('/invoices', data),
  update:       (id, data) => api.patch(`/invoices/${id}`, data),
  updateStatus: (id, status) => api.patch(`/invoices/${id}/status`, { status }),
  getPaymentLink: (id) => api.get(`/invoices/${id}/payment-link`),
  createPaymentLink: (id) => api.post(`/invoices/${id}/payment-link`),
  sendEmail:    (id) => api.post(`/invoices/${id}/send-email`),
  sendReminder: (id) => api.post(`/invoices/${id}/send-reminder`),
  generatePDF:  (id) => api.post(`/invoices/${id}/generate-pdf`),
  delete:       (id) => api.delete(`/invoices/${id}`),
};

export const paymentService = {
  getAll:  (params) => api.get('/payments', { params }),
  record:  (data) => api.post('/payments', data),
  reverse: (id) => api.delete(`/payments/${id}`),
};

export const dashboardService = {
  get: () => api.get('/dashboard'),
};

export const reportsService = {
  getSummary: (year) => api.get('/reports/summary', { params: { year } }),
};

export const recurringService = {
  getAll: () => api.get('/recurring'),
  create: (data) => api.post('/recurring', data),
  update: (id, data) => api.patch(`/recurring/${id}`, data),
  delete: (id) => api.delete(`/recurring/${id}`),
};

export const aiService = {
  parseInvoice: (text) => api.post('/ai/parse-invoice', { text }),
  extractImage: (formData) => api.post('/ai/extract-image', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  transcribeVoice: (formData) => api.post('/ai/transcribe-voice', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  getInsights:  () => api.get('/ai/insights'),
  chat:         (message, history) => api.post('/ai/chat', { message, history }),
};
