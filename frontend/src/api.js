import { handleStaticFallback } from './localFallback';

const TOKEN_KEY = 'uxaudit_token';
const USER_KEY = 'uxaudit_user';
const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/+$/, '');

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(token, user) {
  if (!token || !user) return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const isStaticHost =
    !API_BASE &&
    typeof window !== 'undefined' &&
    !['localhost', '127.0.0.1'].includes(window.location.hostname);

  if (isStaticHost) {
    return await handleStaticFallback(path, options);
  }

  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  try {
    const res = await fetch(url, { ...options, headers });
    if ((res.status === 405 || res.status === 404) && !API_BASE) {
      return await handleStaticFallback(path, options);
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.detail || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  } catch (err) {
    if (!API_BASE && (err.name === 'TypeError' || err.status === 405 || err.status === 502)) {
      return await handleStaticFallback(path, options);
    }
    throw err;
  }
}

export const api = {
  // Auth & 2FA & Google
  signup: (payload) => request('/api/auth/signup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  verify2FA: (payload) => request('/api/auth/verify-2fa', { method: 'POST', body: JSON.stringify(payload) }),
  resend2FA: (payload) => request('/api/auth/resend-2fa', { method: 'POST', body: JSON.stringify(payload) }),
  googleSignIn: (payload) => request('/api/auth/google', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),
  getSecurityOverview: () => request('/api/auth/security'),
  toggle2FA: (enabled) => request('/api/auth/toggle-2fa', { method: 'POST', body: JSON.stringify({ enabled }) }),

  // Evaluations
  listEvaluations: () => request('/api/evaluations'),
  getEvaluation: (id) => request(`/api/evaluations/${id}`),
  evaluateScreenshot: (formData) => request('/api/evaluations/screenshot', { method: 'POST', body: formData }),
  evaluateUrlOrHtml: (payload) => request('/api/evaluations/url', { method: 'POST', body: JSON.stringify(payload) }),
  runDemo: (payload) => request('/api/evaluations/demo', { method: 'POST', body: JSON.stringify(payload) }),
  toggleIssueResolved: (evalId, issueId, is_resolved) =>
    request(`/api/evaluations/${evalId}/issues/${issueId}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_resolved }),
    }),
  deleteEvaluation: (evalId) => request(`/api/evaluations/${evalId}`, { method: 'DELETE' }),

  // Validation Lab (RQ1 & RQ3)
  listExpertAnnotations: () => request('/api/validation/expert'),
  createExpertAnnotation: (payload) =>
    request('/api/validation/expert', { method: 'POST', body: JSON.stringify(payload) }),
  listSusResponses: () => request('/api/validation/sus'),
  submitSus: (payload) => request('/api/validation/sus', { method: 'POST', body: JSON.stringify(payload) }),

  // Settings
  getSettings: () => request('/api/settings'),
  updateSettings: (payload) => request('/api/settings', { method: 'PUT', body: JSON.stringify(payload) }),

  // Leo Assistant
  chatWithLeo: (payload) => request('/api/chat', { method: 'POST', body: JSON.stringify(payload) }),
};
