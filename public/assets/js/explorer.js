/* Vehicle explorer: filterable register with a deep-linkable detail view. */
import {
  getJSON, debounce, escapeHTML, fmtCoord, fmtDate, relTime,
  readParams, writeParams, setParam, statusClass, statusLabel,
} from './api-client.js';
import { highlightJSON } from './json.js';

const listEl = document.querySelector('#explorerList');
const countEl = document.querySelector('#explorerCount');
const pageInfoEl = document.querySelector('#explorerPageInfo');
const rangeEl = document.querySelector('#explorerRange');
const prevBtn = document.querySelector('#explorerPrev');
const nextBtn = document.querySelector('#explorerNext');
const searchEl = document.querySelector('#explorerSearch');
const sortEl = document.querySelector('#explorerSort');
const detailBody = document.querySelector('#explorerDetailBody');
const detailId = document.querySelector('#detailId');
const detailPanel = document.querySelector('#explorerDetail');

const STATUSES = ['active', 'idle', 'offline', 'maintenance'];
const SORTS = ['id', 'plate', 'driver', 'city', 'status', 'lastSeen'];
const PAGE_SIZE = 20;

const params = readParams();
const state = {
  vehicles: [],
  q: params.get('q') || '',
  status: STATUSES.includes(params.get('status')) ? params.get('status') : 'all',
  sort: SORTS.includes(params.get('sort')) ? params.get('sort') : 'id',
  page: Math.max(1, Number(params.get('page')) || 1),
  selectedId: Number(params.get('id')) || null,
};

if (searchEl) searchEl.value = state.q;
if (sortEl) sortEl.value = state.sort;
document.querySelectorAll('.explorer-filter-row .chip').forEach(chip => {
  const on = chip.dataset.status === state.status;
  chip.classList.toggle('is-active', on);
  chip.setAttribute('aria-pressed', String(on));
});

function syncUrl() {
  const next = new URLSearchParams();
  setParam(next, 'q', state.q);
  setParam(next, 'status', state.status);
  setParam(next, 'sort', state.sort === 'id' ? null : state.sort);
  setParam(next, 'page', state.page === 1 ? null : state.page);
  setParam(next, 'id', state.selectedId);
  writeParams(next);
}

function filtered() {
  const needle = state.q.trim().toLowerCase();
  return state.vehicles
    .filter(v => state.status === 'all' || v.status === state.status)
    .filter(v => !needle || String(v.id) === needle || [v.plate, v.driver, v.city, v.state, v.vin, v.type, v.make, v.model, v.status]
      .some(value => String(value || '').toLowerCase().includes(needle)))
    .sort((a, b) => {
      const av = a[state.sort];
      const bv = b[state.sort];
      let cmp;
      if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv;
      else cmp = String(av).localeCompare(String(bv), undefined, { sensitivity: 'base' });
      return cmp !== 0 ? cmp : a.id - b.id;
    });
}

function renderList() {
  const rows = filtered();
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  state.page = Math.min(state.page, pages);
  const start = (state.page - 1) * PAGE_SIZE;
  const slice = rows.slice(start, start + PAGE_SIZE);

  if (countEl) countEl.textContent = `${rows.length} / ${state.vehicles.length}`;
  if (pageInfoEl) pageInfoEl.textContent = `Page ${state.page} of ${pages}`;
  if (rangeEl) rangeEl.textContent = rows.length ? `${start + 1}–${start + slice.length} of ${rows.length}` : 'No matches';
  if (prevBtn) prevBtn.disabled = state.page <= 1;
  if (nextBtn) nextBtn.disabled = state.page >= pages;

  if (slice.length === 0) {
    listEl.innerHTML = '<div class="empty-state"><span class="empty-title">No matching records</span><span>Try a different search or status.</span></div>';
    return;
  }

  listEl.innerHTML = slice.map(v => `
    <button class="record${v.id === state.selectedId ? ' is-selected' : ''}" type="button" data-id="${v.id}" aria-pressed="${v.id === state.selectedId}">
      <span class="plate plate--row record-plate">${escapeHTML(v.plate)}</span>
      <span class="record-main">
        <span class="record-driver">${escapeHTML(v.driver)}</span>
        <span class="record-meta">#${v.id} · ${escapeHTML(v.city)}, ${escapeHTML(v.state)} · ${escapeHTML(v.type)}</span>
      </span>
      <span class="badge badge--${statusClass(v.status)}">${escapeHTML(statusLabel(v.status))}</span>
      <span class="record-coord">${fmtCoord(v.lat)}, ${fmtCoord(v.lng)}</span>
    </button>`).join('');
}

function renderDetail() {
  const v = state.vehicles.find(item => item.id === state.selectedId);
  if (!v) {
    detailId.textContent = 'No selection';
    detailBody.innerHTML = '<div class="empty-state"><span class="empty-title">Nothing selected</span><span>Choose a vehicle from the register to inspect it.</span></div>';
    return;
  }

  detailId.textContent = `#${v.id}`;
  const px = Math.min(96, Math.max(4, ((v.lng + 125) / 59) * 100));
  const py = Math.min(96, Math.max(4, ((49 - v.lat) / 25) * 100));

  detailBody.innerHTML = `
    <div class="record-head">
      <span class="plate plate--dialog">${escapeHTML(v.plate)}</span>
      <span class="badge badge--${statusClass(v.status)}">${escapeHTML(statusLabel(v.status))}</span>
    </div>
    <p class="record-driver-line">${escapeHTML(v.driver)} · ${escapeHTML(v.make)} ${escapeHTML(v.model)} ${v.year}</p>
    <dl class="detail-grid">
      <div><dt>Vehicle</dt><dd>#${v.id} · ${escapeHTML(v.type)}</dd></div>
      <div><dt>VIN</dt><dd class="mono-sm">${escapeHTML(v.vin)}</dd></div>
      <div><dt>Location</dt><dd>${escapeHTML(v.city)}, ${escapeHTML(v.state)}</dd></div>
      <div><dt>Coordinates</dt><dd class="mono-sm">${fmtCoord(v.lat)}, ${fmtCoord(v.lng)}</dd></div>
      <div><dt>Speed</dt><dd>${Number(v.speed) || 0} mph · ${v.heading}°</dd></div>
      <div><dt>Fuel</dt><dd>${v.fuel}%</dd></div>
      <div><dt>Odometer</dt><dd>${Number(v.odometer).toLocaleString()} mi</dd></div>
      <div><dt>Last seen</dt><dd>${fmtDate(v.lastSeen)} · ${relTime(v.lastSeen)}</dd></div>
    </dl>
    <div class="detail-plot" aria-hidden="true">
      <span class="detail-plot-pin"></span>
      <span class="detail-plot-axis detail-plot-axis--x">lng ${fmtCoord(v.lng)}</span>
      <span class="detail-plot-axis detail-plot-axis--y">lat ${fmtCoord(v.lat)}</span>
    </div>
    <p class="detail-plot-caption label">Relative position · continental US bounds</p>
    <details class="raw-block" open>
      <summary class="raw-summary">Raw JSON <span class="label">GET /api/vehicles/${v.id}</span></summary>
      <pre class="json-block" id="rawJson">${highlightJSON(v)}</pre>
    </details>
    <div class="detail-actions">
      <button class="btn btn-ghost btn-sm" type="button" data-copy="#rawJson">Copy JSON</button>
      <a class="btn btn-ghost btn-sm" href="/api/vehicles/${v.id}" target="_blank" rel="noopener">Open API record ↗</a>
    </div>`;
  const plot = detailBody.querySelector('.detail-plot');
  if (plot) {
    plot.style.setProperty('--px', `${px}%`);
    plot.style.setProperty('--py', `${py}%`);
  }
}

function selectVehicle(id, { scroll = false } = {}) {
  state.selectedId = Number(id);
  const rows = filtered();
  const index = rows.findIndex(v => v.id === state.selectedId);
  if (index >= 0) state.page = Math.floor(index / PAGE_SIZE) + 1;
  renderList();
  renderDetail();
  syncUrl();
  if (scroll && window.matchMedia('(max-width: 980px)').matches) {
    detailPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

listEl.addEventListener('click', event => {
  const record = event.target.closest('.record[data-id]');
  if (record) selectVehicle(record.dataset.id, { scroll: true });
});

searchEl.addEventListener('input', debounce(event => {
  state.q = event.target.value;
  state.page = 1;
  state.selectedId = null;
  renderList();
  renderDetail();
  syncUrl();
}, 140));

document.querySelectorAll('.explorer-filter-row .chip').forEach(chip => {
  chip.addEventListener('click', () => {
    state.status = chip.dataset.status;
    state.page = 1;
    state.selectedId = null;
    document.querySelectorAll('.explorer-filter-row .chip').forEach(c => {
      const on = c === chip;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', String(on));
    });
    renderList();
    renderDetail();
    syncUrl();
  });
});

sortEl.addEventListener('change', () => {
  state.sort = sortEl.value;
  state.page = 1;
  renderList();
  syncUrl();
});

prevBtn.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; renderList(); syncUrl(); } });
nextBtn.addEventListener('click', () => { state.page += 1; renderList(); syncUrl(); });

async function boot() {
  try {
    const body = await getJSON('/api/vehicles?limit=400');
    state.vehicles = body.data;
    if (state.selectedId) {
      const index = filtered().findIndex(v => v.id === state.selectedId);
      if (index < 0) state.selectedId = null;
      else state.page = Math.floor(index / PAGE_SIZE) + 1;
    }
    renderList();
    renderDetail();
    if (state.selectedId) syncUrl();
  } catch (error) {
    listEl.innerHTML = `<div class="empty-state"><span class="empty-title">Register unavailable</span><span>${escapeHTML(error.message)}</span></div>`;
  }
}

boot();
