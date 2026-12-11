/* Shared API client + formatting helpers. No dependencies. */
import { demoResponse, isApiPath } from './demo-api.js';

export const API_BASE = '';

function detectStaticDemo() {
  try {
    if (localStorage.getItem('fleet.demo') === '1') return true;
  } catch { /* storage unavailable */ }
  return location.hostname.endsWith('github.io');
}

/** True on the GitHub Pages deployment (or when forced with localStorage). */
export const STATIC_DEMO = detectStaticDemo();

export function apiUrl(path) {
  return `${API_BASE}${path}`;
}

/** Low-level fetch that transparently serves the read-only demo API on Pages. */
export async function rawFetch(path, options = {}) {
  if (STATIC_DEMO && isApiPath(path)) return demoResponse(path, options);
  return fetch(apiUrl(path), options);
}

export class ApiError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

export async function apiFetch(path, options = {}) {
  const res = await rawFetch(path, {
    headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
    ...options,
  });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    const message = body && typeof body === 'object' && body.error ? body.error : `HTTP ${res.status}`;
    throw new ApiError(message, res.status, body);
  }
  return body;
}

export const getJSON = path => apiFetch(path);
export const postJSON = (path, data) => apiFetch(path, { method: 'POST', body: JSON.stringify(data) });
export const patchJSON = (path, data) => apiFetch(path, { method: 'PATCH', body: JSON.stringify(data) });
export const deleteJSON = path => apiFetch(path, { method: 'DELETE' });

const numberFormatter = new Intl.NumberFormat('en-US');
export const fmtNumber = value => numberFormatter.format(Number(value) || 0);
export const fmtCoord = value => Number(value).toFixed(4);
export const fmtCompact = value => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(value) || 0);

export function fmtTime(iso) {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' });
}

export function relTime(iso, now = Date.now()) {
  if (!iso) return 'never';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 'never';
  const seconds = Math.max(0, Math.round((now - t) / 1000));
  if (seconds < 5) return 'just now';
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function debounce(fn, wait = 180) {
  let timer;
  const debounced = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}

export function statusClass(status) {
  return ['active', 'idle', 'offline', 'maintenance'].includes(status) ? status : 'muted';
}

export function statusLabel(status) {
  return String(status || 'unknown').replace(/^\w/, c => c.toUpperCase());
}

/** Read and write URL query state without reloading the page. */
export function readParams() {
  return new URLSearchParams(window.location.search);
}

export function writeParams(params, { replace = true } = {}) {
  const qs = params.toString();
  const url = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  if (replace) window.history.replaceState(null, '', url);
  else window.history.pushState(null, '', url);
}

export function setParam(params, key, value) {
  if (value === null || value === undefined || value === '' || value === 'all') params.delete(key);
  else params.set(key, value);
}
