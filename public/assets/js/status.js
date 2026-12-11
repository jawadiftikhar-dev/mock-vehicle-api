/* Status board: real checks against the running service, from the browser. */
import { escapeHTML, fmtTime, relTime, rawFetch } from './api-client.js';

const checksEl = document.querySelector('#statusChecks');
const overallBadge = document.querySelector('#overallBadge');
const overallText = document.querySelector('#overallText');
const overallSub = document.querySelector('#overallSub');
const overallLight = document.querySelector('#overallLight');
const checkedAtEl = document.querySelector('#checkedAt');
const runBtn = document.querySelector('#runChecks');

async function timed(fn) {
  const started = performance.now();
  try {
    const detail = await fn();
    return { ok: true, ms: Math.max(1, Math.round(performance.now() - started)), detail };
  } catch (error) {
    return { ok: false, ms: Math.max(1, Math.round(performance.now() - started)), detail: error.message };
  }
}

async function fetchJson(path) {
  const res = await rawFetch(path, { headers: { Accept: 'application/json' }, cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function checkStream() {
  const controller = new AbortController();
  try {
    const res = await rawFetch('/api/positions', { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = res.headers.get('content-type') || '';
    if (!type.includes('text/event-stream')) throw new Error(`Unexpected content-type: ${type}`);
    return 'event-stream open';
  } finally {
    controller.abort();
  }
}

const CHECKS = [
  { name: 'API health', path: '/api/health', run: async () => { const body = await fetchJson('/api/health'); return `${body.status} · v${body.version}`; } },
  { name: 'Vehicle register', run: async () => { const body = await fetchJson('/api/vehicles?limit=1'); return `${body.meta.dataset} records`; } },
  { name: 'Fleet statistics', run: async () => { const body = await fetchJson('/api/stats'); return `${body.data.total} vehicles · ${body.data.cities} cities`; } },
  { name: 'SSE stream', run: checkStream },
  { name: 'OpenAPI contract', run: async () => { const body = await fetchJson('/api/openapi.json'); return `OpenAPI ${body.openapi}`; } },
  { name: 'Static site', run: async () => { const res = await fetch(location.href, { cache: 'no-store' }); if (!res.ok) throw new Error(`HTTP ${res.status}`); return `HTTP ${res.status} · ${document.title.split('|')[0].trim()}`; } },
];

function renderChecks(results) {
  checksEl.innerHTML = results.map(({ name, result }) => `
    <li class="status-check ${result.ok ? 'is-ok' : 'is-down'}">
      <span class="status-light ${result.ok ? 'status-light--ok' : 'status-light--down'}" aria-hidden="true"></span>
      <span class="status-check-name">${escapeHTML(name)}</span>
      <span class="status-check-detail">${escapeHTML(result.detail)}</span>
      <span class="status-check-ms">${result.ms} ms</span>
      <span class="visually-hidden">${result.ok ? 'Operational' : 'Failing'}</span>
    </li>`).join('');
}

function renderRuntime(health) {
  const set = (key, value) => {
    const el = document.querySelector(`[data-runtime="${key}"]`);
    if (el) el.textContent = value;
  };
  set('node', health.node);
  const mins = Math.floor(health.uptimeSeconds / 60);
  set('uptime', mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m ${health.uptimeSeconds % 60}s`);
  set('clients', String(health.stream.clients));
  set('events', String(health.stream.eventsSent));
  set('updated', health.dataset.updatedAt ? relTime(health.dataset.updatedAt) : 'unchanged');
  const version = document.querySelector('#runtimeVersion');
  if (version) version.textContent = `v${health.version}`;
}

function renderDataset(stats) {
  const map = { total: stats.total, cities: stats.cities, states: stats.states, speed: `${stats.avgSpeed} mph` };
  for (const [key, value] of Object.entries(map)) {
    const el = document.querySelector(`[data-dataset="${key}"]`);
    if (el) el.textContent = String(value);
  }
}

async function run() {
  runBtn.disabled = true;
  runBtn.textContent = 'Checking…';
  overallBadge.className = 'badge badge--muted';
  overallBadge.innerHTML = '<span class="dot" aria-hidden="true"></span>Checking';

  const results = await Promise.all(CHECKS.map(async check => ({ name: check.name, result: await timed(check.run) })));
  renderChecks(results);

  const failures = results.filter(({ result }) => !result.ok);
  const healthy = failures.length === 0;
  overallBadge.className = `badge ${healthy ? 'badge--live' : 'badge--idle'}`;
  overallBadge.innerHTML = `<span class="dot" aria-hidden="true"></span>${healthy ? 'Operational' : `${failures.length} failing`}`;
  overallLight.className = `status-light ${healthy ? 'status-light--ok' : 'status-light--down'}`;
  overallText.textContent = healthy ? 'All systems operational' : 'Degraded service';
  overallSub.textContent = healthy
    ? `${results.length} of ${results.length} checks passed. The API, stream and site are responding.`
    : `${failures.map(f => f.name).join(', ')} failing. Inspect the checks below.`;
  checkedAtEl.textContent = `Checked at ${fmtTime(new Date().toISOString())}`;

  try {
    const health = await fetchJson('/api/health');
    renderRuntime(health);
    const stats = await fetchJson('/api/stats');
    renderDataset(stats.data);
  } catch { /* checks already report the failure */ }

  runBtn.disabled = false;
  runBtn.textContent = 'Run checks';
}

runBtn.addEventListener('click', run);
run();
setInterval(run, 30000);
