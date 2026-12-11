const TOKEN_KEY = 'mirage_dashboard_token';
const API_BASE = import.meta.env.VITE_API_BASE || '';

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY);
}

export class UnauthorizedError extends Error {
  constructor(message = 'Unauthorized') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

async function request(path, options = {}, overrideToken = null) {
  const token = overrideToken ?? getToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'x-dashboard-token': token,
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    throw new UnauthorizedError('Invalid dashboard token');
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      // ignore non-json error body
    }
    throw new Error(message);
  }

  return res.json();
}

export async function verifyToken(token) {
  return request('/api/stats', {}, token);
}

export async function fetchSessions({ status = '', limit = 50, cursor = '' } = {}) {
  const params = new URLSearchParams();
  if (status) params.set('status', status);
  if (limit) params.set('limit', String(limit));
  if (cursor) params.set('cursor', cursor);
  const qs = params.toString();
  return request(`/api/sessions${qs ? `?${qs}` : ''}`);
}

export async function fetchSessionDetail(id) {
  return request(`/api/sessions/${encodeURIComponent(id)}`);
}

export async function regenerateProfile(id) {
  return request(`/api/sessions/${encodeURIComponent(id)}/profile`, {
    method: 'POST',
  });
}

export async function fetchStats() {
  return request('/api/stats');
}

export async function fetchIndicators({ type = '', limit = 200 } = {}) {
  const params = new URLSearchParams();
  if (type) params.set('type', type);
  if (limit) params.set('limit', String(limit));
  const qs = params.toString();
  return request(`/api/indicators${qs ? `?${qs}` : ''}`);
}

export async function downloadIndicators(format, type = '') {
  const token = getToken();
  const params = new URLSearchParams({ format });
  if (type) params.set('type', type);

  const res = await fetch(`${API_BASE}/api/indicators/export?${params.toString()}`, {
    headers: {
      'x-dashboard-token': token,
    },
  });

  if (res.status === 401) {
    throw new UnauthorizedError('Invalid dashboard token');
  }
  if (!res.ok) {
    throw new Error(`Export failed (${res.status})`);
  }

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = format === 'csv' ? 'mirage-indicators.csv' : 'mirage-indicators.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
