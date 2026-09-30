import axios from 'axios';

// Empty by default: a relative base makes the browser call the API on the same
// origin that served the app, which is what nginx proxies on the server. Set
// VITE_API_BASE_URL only when the API lives on another origin (e.g. during local
// dev against a backend on localhost:8000).
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach Bearer token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: auto refresh token on 401
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem('refresh_token');

      if (refreshToken) {
        try {
          const res = await axios.post(`${API_BASE_URL}/auth/refresh/`, {
            refresh: refreshToken,
          });
          const newAccess = res.data.access;
          localStorage.setItem('access_token', newAccess);
          originalRequest.headers.Authorization = `Bearer ${newAccess}`;
          return api(originalRequest);
        } catch (refreshErr) {
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          window.location.href = '/login';
        }
      } else {
        localStorage.removeItem('access_token');
        localStorage.removeItem('refresh_token');
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (email_entreprise, password) =>
    axios.post(`${API_BASE_URL}/auth/login/`, { email_entreprise, password }),
  loginWithGoogle: (credential) =>
    axios.post(`${API_BASE_URL}/auth/google/`, { credential }),
  getProfile: () => api.get('/employees/me/'),
  getEmployees: () => api.get('/employees/'),
};

export const ticketsAPI = {
  getTickets: (params) => api.get('/tickets/', { params }),
  getTicket: (id) => api.get(`/tickets/${id}/`),
  createTicket: (data) => api.post('/tickets/', data),
  clarify: (description, equipement) => api.post('/tickets/clarify/', { description, equipement: equipement || null }),
  validateChef: (id) => api.post(`/tickets/${id}/validate_chef/`),
  rejectChef: (id, commentaire) => api.post(`/tickets/${id}/reject_chef/`, { commentaire }),
  assignTicket: (id, intervenant) => api.post(`/tickets/${id}/assign/`, { intervenant }),
  startTicket: (id) => api.post(`/tickets/${id}/start/`),
  resolveTicket: (id, rapport_final) => api.post(`/tickets/${id}/resolve/`, { rapport_final }),
  closeTicket: (id) => api.post(`/tickets/${id}/close/`),
  deleteTicket: (id) => api.delete(`/tickets/${id}/`),
  cancelTicket: (id, justification) => api.post(`/tickets/${id}/cancel/`, { justification }),
};

export const inventoryAPI = {
  getEquipement: () => api.get('/inventory/'),
  createEquipement: (data) => api.post('/inventory/', data),
  updateEquipement: (num_inventaire, data) => api.put(`/inventory/${num_inventaire}/`, data),
  deleteEquipement: (num_inventaire) => api.delete(`/inventory/${num_inventaire}/`),
  getTypes: () => api.get('/inventory/types/'),
  createType: (data) => api.post('/inventory/types/', data),
};

export const orgAPI = {
  getPostes: () => api.get('/employees/postes/'),
  createPoste: (data) => api.post('/employees/postes/', data),
  deletePoste: (id) => api.delete(`/employees/postes/${id}/`),

  getAffectations: () => api.get('/employees/affectations/'),
  createAffectation: (data) => api.post('/employees/affectations/', data),
  deleteAffectation: (id) => api.delete(`/employees/affectations/${id}/`),

  getBureaux: () => api.get('/employees/bureaux/'),
  createBureau: (data) => api.post('/employees/bureaux/', data),
  deleteBureau: (id) => api.delete(`/employees/bureaux/${id}/`),
};

export const historyAPI = {
  // Combined, newest-first timeline of employee poste/affectation/bureau
  // changes. Pass a matricule to scope it to a single employee.
  getEmployeeHistory: (matricule) =>
    api.get('/employees/history/', matricule ? { params: { employe: matricule } } : undefined),
};

export default api;
