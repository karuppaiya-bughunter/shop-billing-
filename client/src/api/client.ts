import axios from 'axios';

const envBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api';

const isLocalHost =
  typeof window !== 'undefined' &&
  ['localhost', '127.0.0.1'].includes(window.location.hostname);

const isLocalDevApiTarget =
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/api\/?$/i.test(envBaseUrl);

const resolvedBaseUrl =
  typeof window !== 'undefined' && isLocalDevApiTarget && (!isLocalHost || ['5173', '4173'].includes(window.location.port))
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

const API_UNAVAILABLE_LOCAL =
  'Backend server is not reachable on port 5000. Start the backend server (cd server && npm run dev).';

const API_UNAVAILABLE_REMOTE =
  'Backend API server is not connected to this deployment yet. Host the Express + MongoDB backend and set VITE_API_BASE_URL in Netlify environment variables.';

apiClient.interceptors.request.use((config) => {
  config.headers['X-Active-Role'] = getActiveRole();
  if (authTokenMemory && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${authTokenMemory}`;
  }
  return config;
});

apiClient.interceptors.response.use((response) => {
  const expectedType = response.config.responseType;
  if (expectedType && expectedType !== 'json') {
    return response;
  }

  const contentType = String(response.headers?.['content-type'] || '').toLowerCase();
  if (
    contentType.includes('text/html') ||
    typeof response.data === 'string' ||
    response.data === null ||
    typeof response.data !== 'object'
  ) {
    throw new Error(isLocalHost ? API_UNAVAILABLE_LOCAL : API_UNAVAILABLE_REMOTE);
  }

  return response;
});

export function getApiErrorMessage(err: unknown, fallback = 'Operation failed'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { message?: string; details?: Record<string, string[]> } | undefined;
    if (data && typeof data === 'object' && data.message) {
      if (data.details && typeof data.details === 'object') {
        const firstField = Object.values(data.details).flat()[0];
        if (firstField) return `${data.message}: ${firstField}`;
      }
      return data.message;
    }
    if (err.response?.status && err.response.status >= 500 && typeof err.response.data !== 'object') {
      return isLocalHost ? API_UNAVAILABLE_LOCAL : API_UNAVAILABLE_REMOTE;
    }
    if (!err.response && !isLocalHost) {
      return API_UNAVAILABLE_REMOTE;
    }
    if (err.message) return err.message;
  }
  if (err instanceof Error) return err.message;
  return fallback;
}
