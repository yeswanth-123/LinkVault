import axios from 'axios';

const API_BASE = '/api';

const api = axios.create({
  baseURL: API_BASE,
});

// Attach JWT token to every request if available
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const signupUser = async (name, email, password) => {
  const response = await api.post('/auth/signup', { name, email, password });
  return response.data;
};

export const loginUser = async (email, password) => {
  const response = await api.post('/auth/login', { email, password });
  return response.data;
};

export const getCurrentUser = async () => {
  const response = await api.get('/auth/me');
  return response.data;
};

export const uploadPaste = async (formData) => {
  const response = await api.post('/paste', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return response.data;
};

export const getPasteMeta = async (id) => {
  const response = await api.get(`/paste/${id}`);
  return response.data;
};

export const accessPaste = async (id, password = null) => {
  const response = await api.post(`/paste/${id}/access`, { password });
  return response.data;
};

export const getDownloadUrl = (id, password = null) => {
  let url = `${API_BASE}/paste/${id}/download`;
  if (password) {
    url += `?password=${encodeURIComponent(password)}`;
  }
  return url;
};

export const downloadFile = async (id, password = null) => {
  const url = getDownloadUrl(id, password);
  const response = await fetch(url);
  if (!response.ok) {
    let errorData = { error: 'Download failed.' };
    try {
      errorData = await response.json();
    } catch {}
    const err = new Error(errorData.error);
    err.status = response.status;
    throw err;
  }
  const disposition = response.headers.get('Content-Disposition');
  let filename = 'download';
  if (disposition) {
    const match = disposition.match(/filename="?(.+?)"?$/i);
    if (match) filename = match[1];
  }
  const blob = await response.blob();
  return { blob, filename };
};

export const confirmDownload = async (id) => {
  const response = await api.post(`/paste/${id}/downloaded`);
  return response.data;
};

export const deletePaste = async (id) => {
  const response = await api.delete(`/paste/${id}`);
  return response.data;
};

export const getMyPastes = async () => {
  const response = await api.get('/paste/user/my-pastes');
  return response.data;
};

export const updatePasteExpiry = async (id, expiresAt) => {
  const response = await api.patch(`/paste/${id}/expiry`, { expiresAt });
  return response.data;
};

export default api;
