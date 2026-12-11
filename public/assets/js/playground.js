/* API playground: compose a real request and inspect the real response. */
import { escapeHTML, fmtNumber, rawFetch, STATIC_DEMO } from './api-client.js';
import { highlightJSON } from './json.js';

const form = document.querySelector('#requestForm');
const methodEl = document.querySelector('#reqMethod');
const pathEl = document.querySelector('#reqPath');
const paramList = document.querySelector('#paramList');
const addParamBtn = document.querySelector('#addParam');
const bodyField = document.querySelector('#bodyField');
const bodyEl = document.querySelector('#reqBody');
const bodyError = document.querySelector('#bodyError');
const sendBtn = document.querySelector('#sendBtn');
const resetBtn = document.querySelector('#resetRequest');
const openLink = document.querySelector('#openRequest');
const presetGroups = document.querySelector('#presetGroups');
const historyList = document.querySelector('#historyList');
const clearHistory = document.querySelector('#clearHistory');
const responseStatus = document.querySelector('#responseStatus');
const responseTime = document.querySelector('#responseTime');
const responseSize = document.querySelector('#responseSize');
const responseBody = document.querySelector('#responseBody');
const responseHeaders = document.querySelector('#responseHeaders');

const HISTORY_KEY = 'fleet.playground.history';
let paramSeq = 0;

const PRESETS = [
  {
    group: 'Vehicles',
    items: [
      { label: 'List vehicles', method: 'GET', path: '/api/vehicles?limit=5' },
      { label: 'Filter active', method: 'GET', path: '/api/vehicles?status=active&limit=3&sort=plate' },
      { label: 'Search driver', method: 'GET', path: '/api/vehicles?q=Smith' },
      { label: 'Get vehicle 7', method: 'GET', path: '/api/vehicles/7' },
      { label: 'Set maintenance', method: 'PATCH', path: '/api/vehicles/7', body: '{\n  "status": "maintenance"\n}' },
    ],
  },
  {
    group: 'Stream & actions',
    items: [
      { label: 'Emit position event', method: 'POST', path: '/api/stream/emit', body: '{}' },
      { label: 'Post dispatch note', method: 'POST', path: '/api/actions', body: '{\n  "type": "dispatch-note",\n  "vehicleId": 7,\n  "note": "Check tire pressure"\n}' },
      { label: 'List actions', method: 'GET', path: '/api/actions' },
      { label: 'Clear actions', method: 'DELETE', path: '/api/actions' },
    ],
  },
  {
    group: 'System',
    items: [
      { label: 'Fleet stats', method: 'GET', path: '/api/stats' },
      { label: 'Health', method: 'GET', path: '/api/health' },
      { label: 'API index', method: 'GET', path: '/api' },
      { label: 'OpenAPI document', method: 'GET', path: '/api/openapi.json' },
    ],
  },
];

function addParam(key = '', value = '') {
  paramSeq += 1;
  const row = document.createElement('div');
  row.className = 'param-row';
  row.innerHTML = `
    <label class="visually-hidden" for="paramKey${paramSeq}">Parameter name</label>
    <input class="input" id="paramKey${paramSeq}" data-param-key placeholder="key" value="${escapeHTML(key)}" spellcheck="false" autocomplete="off">
    <label class="visually-hidden" for="paramValue${paramSeq}">Parameter value</label>
    <input class="input" id="paramValue${paramSeq}" data-param-value placeholder="value" value="${escapeHTML(value)}" spellcheck="false" autocomplete="off">
    <button class="btn-icon" type="button" data-remove-param aria-label="Remove parameter">✕</button>`;
  paramList.appendChild(row);
}

function paramRows() {
  return [...paramList.querySelectorAll('.param-row')].map(row => ({
    key: row.querySelector('[data-param-key]').value.trim(),
    value: row.querySelector('[data-param-value]').value.trim(),
  }));
}

function buildPath() {
  const raw = pathEl.value.trim() || '/';
  const [inlinePath, inlineQuery = ''] = raw.split('?');
  const base = inlinePath.startsWith('/') ? inlinePath : `/${inlinePath}`;
  const search = new URLSearchParams(inlineQuery);
  for (const { key, value } of paramRows()) {
    if (!key) continue;
    if (value === '') search.append(key, '');
    else search.append(key, value);
  }
  const query = search.toString();
  return query ? `${base}?${query}` : base;
}

function syncBodyField() {
  const needsBody = ['POST', 'PATCH'].includes(methodEl.value);
  bodyField.hidden = !needsBody;
  if (needsBody && !bodyEl.value) bodyEl.placeholder = methodEl.value === 'PATCH' ? '{ "status": "maintenance" }' : '{ "type": "dispatch-note" }';
}

function syncOpenLink() {
  if (openLink) openLink.href = buildPath();
}

function setRequest({ method = 'GET', path = '/api/vehicles?limit=5', body = '' }) {
  methodEl.value = method;
  const [pathname, query = ''] = path.split('?');
  pathEl.value = pathname;
  paramList.innerHTML = '';
  for (const [key, value] of new URLSearchParams(query)) addParam(key, value);
  bodyEl.value = body;
  bodyError.hidden = true;
  syncBodyField();
  syncOpenLink();
}

/* ---------- presets ---------- */

presetGroups.innerHTML = PRESETS.map(group => `
  <div class="preset-group">
    <h3 class="preset-group-title">${escapeHTML(group.group)}</h3>
    <div class="preset-buttons">
      ${group.items.map((item, index) => `<button class="preset-btn" type="button" data-preset="${escapeHTML(group.group)}:${index}">
        <span class="method method--${item.method.toLowerCase()}">${item.method}</span>
        <span>${escapeHTML(item.label)}</span>
      </button>`).join('')}
    </div>
  </div>`).join('');

presetGroups.addEventListener('click', event => {
  const button = event.target.closest('[data-preset]');
  if (!button) return;
  const [groupName, index] = button.dataset.preset.split(':');
  const preset = PRESETS.find(g => g.group === groupName)?.items[Number(index)];
  if (preset) setRequest(preset);
});

/* ---------- history ---------- */

function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { return []; }
}

function saveHistory(items) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(items)); } catch { /* ignore */ }
}

function renderHistory() {
  const items = loadHistory();
  if (items.length === 0) {
    historyList.innerHTML = '<p class="label history-empty">No requests yet.</p>';
    return;
  }
  historyList.innerHTML = items.map((item, index) => `
    <button class="history-item" type="button" data-history="${index}">
      <span class="method method--${item.method.toLowerCase()}">${item.method}</span>
      <span class="history-path">${escapeHTML(item.path)}</span>
      <span class="history-time">${new Date(item.at).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' })}</span>
    </button>`).join('');
}

function pushHistory(entry) {
  const items = loadHistory().filter(item => !(item.method === entry.method && item.path === entry.path));
  items.unshift({ ...entry, at: Date.now() });
  saveHistory(items.slice(0, 8));
  renderHistory();
}

historyList.addEventListener('click', event => {
  const button = event.target.closest('[data-history]');
  if (!button) return;
  const item = loadHistory()[Number(button.dataset.history)];
  if (item) setRequest(item);
});

clearHistory.addEventListener('click', () => { saveHistory([]); renderHistory(); });

/* ---------- response ---------- */

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function renderResponse({ status, statusText, ms, text, headers }) {
  const tone = status >= 500 ? 'badge--offline' : status >= 400 ? 'badge--idle' : 'badge--live';
  responseStatus.className = `badge ${tone}`;
  responseStatus.textContent = `${status} ${statusText}`;
  responseTime.textContent = `${ms} ms`;
  responseSize.textContent = formatBytes(new TextEncoder().encode(text).length);

  let parsed = null;
  try { parsed = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  responseBody.innerHTML = parsed !== null
    ? `<pre class="response-pre">${highlightJSON(parsed)}</pre>`
    : `<pre class="response-pre">${escapeHTML(text || '(empty response body)')}</pre>`;

  const rows = [...headers.entries()];
  responseHeaders.innerHTML = `<table class="data-table"><caption class="visually-hidden">Response headers</caption><thead><tr><th scope="col">Header</th><th scope="col">Value</th></tr></thead><tbody>${rows.map(([key, value]) => `<tr><td><code>${escapeHTML(key)}</code></td><td class="header-value">${escapeHTML(value)}</td></tr>`).join('')}</tbody></table>`;
}

async function send(event) {
  event?.preventDefault();
  const method = methodEl.value;
  const fullPath = buildPath();
  const usesBody = ['POST', 'PATCH'].includes(method);
  const rawBody = usesBody ? bodyEl.value.trim() : '';

  if (rawBody) {
    try { JSON.parse(rawBody); bodyError.hidden = true; } catch {
      bodyError.hidden = false;
      bodyEl.focus();
      return;
    }
  }

  sendBtn.disabled = true;
  sendBtn.textContent = 'Sending…';
  const started = performance.now();
  try {
    const res = await rawFetch(fullPath, {
      method,
      headers: {
        Accept: 'application/json',
        ...(rawBody ? { 'Content-Type': 'application/json' } : {}),
      },
      body: rawBody || undefined,
    });
    const text = await res.text();
    const ms = Math.max(1, Math.round(performance.now() - started));
    renderResponse({ status: res.status, statusText: res.statusText, ms, text, headers: res.headers });
    pushHistory({ method, path: fullPath, body: rawBody });
  } catch (error) {
    responseStatus.className = 'badge badge--offline';
    responseStatus.textContent = 'Fetch failed';
    responseTime.textContent = '—';
    responseSize.textContent = '—';
    responseBody.innerHTML = `<pre class="response-pre">${escapeHTML(error.message)}</pre>`;
  } finally {
    sendBtn.disabled = false;
    sendBtn.textContent = 'Send';
  }
}

/* ---------- wiring ---------- */

form.addEventListener('submit', send);
addParamBtn.addEventListener('click', () => { addParam(); paramList.querySelector('.param-row:last-child [data-param-key]')?.focus(); });
paramList.addEventListener('click', event => {
  if (event.target.closest('[data-remove-param]')) {
    event.target.closest('.param-row').remove();
    syncOpenLink();
  }
});
paramList.addEventListener('input', syncOpenLink);
pathEl.addEventListener('input', syncOpenLink);
methodEl.addEventListener('change', () => { syncBodyField(); });
resetBtn.addEventListener('click', () => setRequest({ method: 'GET', path: '/api/vehicles?limit=5' }));

document.querySelectorAll('[data-response-tab]').forEach(tab => {
  tab.addEventListener('click', () => {
    const which = tab.dataset.responseTab;
    document.querySelectorAll('[data-response-tab]').forEach(t => {
      const on = t === tab;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    responseBody.hidden = which !== 'body';
    responseHeaders.hidden = which !== 'headers';
  });
});

document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') send(event);
});

const initial = new URLSearchParams(location.search);
setRequest({
  method: initial.get('method') || 'GET',
  path: initial.get('path') || '/api/vehicles?limit=5',
  body: initial.get('body') || '',
});
renderHistory();
if (STATIC_DEMO && openLink) openLink.hidden = true;
