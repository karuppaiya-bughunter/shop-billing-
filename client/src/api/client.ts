import axios from 'axios';

const envBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api';

const isLocalDevApiTarget =
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/api\/?$/i.test(envBaseUrl);

const resolvedBaseUrl =
  typeof window !== 'undefined' &&
  isLocalDevApiTarget &&
  ['5173', '4173'].includes(window.location.port)
    ? '/api'
    : envBaseUrl;

export const apiClient = axios.create({
  baseURL: resolvedBaseUrl,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let authTokenMemory: string | null = sessionStorage.getItem('epc_token');

export function getActiveRole(): 'admin' | 'staff' {
  const saved = typeof window !== 'undefined' ? localStorage.getItem('epc_active_role') : null;
  return saved === 'staff' ? 'staff' : 'admin';
}

export function setActiveRoleStorage(role: 'admin' | 'staff'): void {
  if (typeof window !== 'undefined') {
    localStorage.setItem('epc_active_role', role);
  }
}

export function setAuthToken(token: string | null): void {
  authTokenMemory = token;
  if (token) {
    sessionStorage.setItem('epc_token', token);
  } else {
    sessionStorage.removeItem('epc_token');
  }
}

apiClient.interceptors.request.use((config) => {
  config.headers['X-Active-Role'] = getActiveRole();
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
    if (err.response?.status && err.response.status >= 500 && typeof err.response.data !== 'object') {
      return 'Backend server is not reachable on port 5000. Start the backend server (cd server && npm run dev).';
    }
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
