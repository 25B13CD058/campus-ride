const TOKEN_KEY = 'campusride_token';
const USER_KEY = 'campusride_user';

// Uses VITE_API_URL in split deployments (e.g., Vercel -> Render).
// Falls back to empty string for local Vite proxy and single-origin FastAPI serving.
export const API_BASE_URL = (import.meta.env?.VITE_API_URL || '').trim().replace(/\/+$/, '');

export function resolveApiUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

export function getWebSocketUrl(wsPath = '/ws/fleet') {
  const normalizedPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  if (API_BASE_URL) {
    const wsBase = API_BASE_URL.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return `${wsBase}${normalizedPath}`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${window.location.host}${normalizedPath}`;
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuth(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

const TRANSIENT_STATUSES = new Set([502, 503, 504]);

function isNetworkFailure(err) {
  if (!err) return false;
  if (err.name === 'TypeError') return true;
  const msg = String(err.message || '').toLowerCase();
  return msg.includes('load failed') || msg.includes('failed to fetch') || msg.includes('networkerror');
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function wakeBackend(timeoutMs = 60000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(resolveApiUrl('/api/health'), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function apiRequest(path, options = {}) {
  const isLogin = path.includes('/api/auth/login');
  const allowRetry = isLogin && !options._retried;

  const token = getToken();
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  let response;
  try {
    response = await fetch(resolveApiUrl(path), {
      ...options,
      headers,
      body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body,
    });
  } catch (err) {
    if (allowRetry && isNetworkFailure(err)) {
      await wakeBackend(45000);
      await sleep(1000);
      return apiRequest(path, { ...options, _retried: true });
    }
    if (isNetworkFailure(err)) {
      throw new ApiError(
        'CampusRide server is waking up or temporarily unreachable. Please wait 20–30 seconds and try again.',
        0,
        null
      );
    }
    throw err;
  }

  if (allowRetry && TRANSIENT_STATUSES.has(response.status)) {
    await wakeBackend(45000);
    await sleep(1000);
    return apiRequest(path, { ...options, _retried: true });
  }

  if (response.status === 401 && !isLogin) {
    clearAuth();
    window.dispatchEvent(new CustomEvent('campusride:unauthorized'));
  }

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!response.ok) {
    let message = 'Request failed. Please try again.';
    if (TRANSIENT_STATUSES.has(response.status)) {
      message = 'CampusRide server is waking up from sleep. Please wait 20–30 seconds and try again.';
    } else if (data?.detail) {
      if (typeof data.detail === 'string') {
        // Avoid dumping raw HTML error pages into the UI banner
        message = data.detail.trim().startsWith('<')
          ? 'Server returned an unexpected response. Please try again in a moment.'
          : data.detail;
      } else if (Array.isArray(data.detail)) {
        message = data.detail.map((e) => `${e.loc?.slice(-1)[0] || 'field'}: ${e.msg}`).join('; ');
      }
    }
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export const api = {
  get: (path) => apiRequest(path, { method: 'GET' }),
  post: (path, body) => apiRequest(path, { method: 'POST', body }),
  put: (path, body) => apiRequest(path, { method: 'PUT', body }),
  patch: (path, body) => apiRequest(path, { method: 'PATCH', body }),
  delete: (path) => apiRequest(path, { method: 'DELETE' }),
};

export function formatTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatCurrency(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}
