import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const apiClient = axios.create({
  baseURL: baseURL.startsWith('http') && window.location.hostname === 'localhost' && window.location.port === '5173'
    ? '/api'
    : baseURL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let authTokenMemory: string | null = sessionStorage.getItem('epc_token');

export function setAuthToken(token: string | null): void {
  authTokenMemory = token;
  if (token) {
    sessionStorage.setItem('epc_token', token);
  } else {
    sessionStorage.removeItem('epc_token');
  }
}

apiClient.interceptors.request.use((config) => {
  if (authTokenMemory && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${authTokenMemory}`;
  }
  return config;
});

export function getApiErrorMessage(err: unknown, fallback = 'Operation failed'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; details?: Record<string, string[]> } | undefined;
    if (data?.message) {
      if (data.details && typeof data.details === 'object') {
        const firstField = Object.values(data.details).flat()[0];
        if (firstField) return `${data.message}: ${firstField}`;
      }
      return data.message;
    }
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
