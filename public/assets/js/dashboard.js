/* Fleet dashboard: client-side register over the live SSE stream. */
import {
  getJSON, patchJSON, postJSON, debounce, escapeHTML, fmtCoord, fmtTime,
  relTime, statusClass, statusLabel,
} from './api-client.js';
import { createFleetStream } from './stream-client.js';

const $ = selector => document.querySelector(selector);
const rowsEl = $('#fleetRows');
const resultCount = $('#resultCount');
const pageInfo = $('#pageInfo');
const prevBtn = $('#prevPage');
const nextBtn = $('#nextPage');
const searchEl = $('#dashSearch');
const pageSizeEl = $('#dashPageSize');
const sortLabel = $('#sortLabel');
const feedEl = $('#feed');
const pauseBtn = $('#pauseBtn');
const clearFeedBtn = $('#clearFeedBtn');
const connectionBadge = $('#connectionBadge');
const feedClock = $('#feedClock');
const pendingLabel = $('#pendingLabel');
const toastStack = $('#toastStack');
const dialog = $('#vehicleDialog');
const dialogBody = $('#dialogBody');
const dispatchForm = $('#dispatchForm');
const dispatchClose = $('#dispatchClose');
const exportBtn = $('#exportBtn');

const QUEUE_KEY = 'fleet.pendingActions';
const MAX_FEED = 60;

const state = {
  vehicles: new Map(),
  filterStatus: 'all',
  filterText: '',
  sortKey: 'id',
  sortDir: 'asc',
  page: 1,
  pageSize: 50,
  events: 0,
  paused: false,
  selectedId: null,
  pending: loadQueue(),
  connection: 'connecting',
};

function loadQueue() {
  try {
    const raw = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
}

function saveQueue() {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(state.pending)); } catch { /* storage unavailable */ }
  if (pendingLabel) {
    pendingLabel.hidden = state.pending.length === 0;
    pendingLabel.textContent = `${state.pending.length} queued action${state.pending.length === 1 ? '' : 's'}`;
  }
}

function toast(message, kind = '') {
  if (!toastStack) return;
  const el = document.createElement('div');
  el.className = `toast${kind ? ` toast--${kind}` : ''}`;
  el.textContent = message;
  toastStack.appendChild(el);
  setTimeout(() => {
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

/* ---------- data views ---------- */

function filtered() {
  const needle = state.filterText.trim().toLowerCase();
  return [...state.vehicles.values()]
    .filter(v => state.filterStatus === 'all' || v.status === state.filterStatus)
    .filter(v => {
      if (!needle) return true;
      return String(v.id) === needle || [v.plate, v.driver, v.status, v.city, v.state, v.type, v.make, v.model]
        .some(value => String(value || '').toLowerCase().includes(needle));
    })
    .sort((a, b) => {
      const av = a[state.sortKey];
      const bv = b[state.sortKey];
      let cmp;
      if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv;
      else cmp = String(av).localeCompare(String(bv), undefined, { sensitivity: 'base' });
      if (cmp !== 0) return cmp * (state.sortDir === 'asc' ? 1 : -1);
      return a.id - b.id;
    });
}

function rowCells(v) {
  return `
    <td class="num">${v.id}</td>
    <td><span class="plate plate--row">${escapeHTML(v.plate)}</span></td>
    <td class="cell-driver">${escapeHTML(v.driver)}</td>
    <td><span class="badge badge--${statusClass(v.status)}">${escapeHTML(statusLabel(v.status))}</span></td>
    <td class="num">${Number(v.speed) || 0} mph</td>
    <td>${escapeHTML(v.city)}, ${escapeHTML(v.state)}</td>
    <td class="num col-coord">${fmtCoord(v.lat)}, ${fmtCoord(v.lng)}</td>
    <td><button class="btn btn-ghost btn-sm" type="button" data-open="${v.id}" aria-label="Inspect vehicle ${escapeHTML(v.plate)}">Inspect</button></td>`;
}

function renderTable() {
  const list = filtered();
  const pages = Math.max(1, Math.ceil(list.length / state.pageSize));
  state.page = Math.min(state.page, pages);
  const start = (state.page - 1) * state.pageSize;
  const slice = list.slice(start, start + state.pageSize);

  if (slice.length === 0) {
    rowsEl.innerHTML = `<tr><td colspan="8"><div class="empty-state"><span class="empty-title">No matching vehicles</span><span>Adjust the search or status filter.</span><button class="btn btn-ghost btn-sm" type="button" data-reset>Reset filters</button></div></td></tr>`;
  } else {
    rowsEl.innerHTML = slice.map(v => `<tr data-id="${v.id}">${rowCells(v)}</tr>`).join('');
  }

  if (resultCount) resultCount.textContent = `${list.length} / ${state.vehicles.size}`;
  if (pageInfo) pageInfo.textContent = `Page ${state.page} of ${pages} · ${list.length} vehicles`;
  if (prevBtn) prevBtn.disabled = state.page <= 1;
  if (nextBtn) nextBtn.disabled = state.page >= pages;
  if (sortLabel) sortLabel.textContent = `Sort · ${state.sortKey} ${state.sortDir}`;
}

function renderStats() {
  const all = [...state.vehicles.values()];
  const count = status => all.filter(v => v.status === status).length;
  const moving = all.filter(v => v.speed > 0);
  const avg = moving.length ? Math.round(moving.reduce((sum, v) => sum + v.speed, 0) / moving.length) : 0;
  const set = (selector, value) => { const el = $(selector); if (el) el.textContent = value; };
  set('[data-stat-total]', all.length);
  set('[data-stat-active]', count('active'));
  set('[data-stat-idle]', count('idle'));
  set('[data-stat-offline]', count('offline'));
  set('[data-stat-speed]', `${avg}`);
  set('[data-stat-events]', state.events);
}

function addFeedItem(v) {
  if (!feedEl) return;
  if (feedEl.querySelector('.empty-state')) feedEl.innerHTML = '';
  const item = document.createElement('div');
  item.className = 'feed-item';
  item.dataset.ts = v.timestamp || new Date().toISOString();
  item.innerHTML = `
    <span class="feed-marker" aria-hidden="true"></span>
    <div class="feed-body">
      <div class="feed-title"><span>${escapeHTML(v.plate)} · ${escapeHTML(v.driver)}</span><span class="feed-time" data-rel>now</span></div>
      <div class="feed-meta">${fmtCoord(v.lat)}, ${fmtCoord(v.lng)} · ${Number(v.speed) || 0} mph · ${escapeHTML(v.city || '')}, ${escapeHTML(v.state || '')}</div>
    </div>`;
  feedEl.prepend(item);
  while (feedEl.children.length > MAX_FEED) feedEl.lastElementChild.remove();
}

function flashRow(id) {
  const row = rowsEl.querySelector(`tr[data-id="${id}"]`);
  if (!row) return;
  row.classList.add('is-flash');
  clearTimeout(row._flashTimer);
  row._flashTimer = setTimeout(() => row.classList.remove('is-flash'), 1200);
}

/* ---------- dialog ---------- */

function openVehicle(id) {
  const v = state.vehicles.get(Number(id));
  if (!v || !dialog) return;
  state.selectedId = v.id;

  const px = Math.min(96, Math.max(4, ((v.lng + 125) / 59) * 100));
  const py = Math.min(96, Math.max(4, ((49 - v.lat) / 25) * 100));

  dialogBody.innerHTML = `
    <div class="dialog-identity">
      <span class="plate plate--dialog">${escapeHTML(v.plate)}</span>
      <span class="badge badge--${statusClass(v.status)}">${escapeHTML(statusLabel(v.status))}</span>
    </div>
    <dl class="detail-grid">
      <div><dt>Vehicle</dt><dd>#${v.id} · ${escapeHTML(v.type)}</dd></div>
      <div><dt>Driver</dt><dd>${escapeHTML(v.driver)}</dd></div>
      <div><dt>Make / model</dt><dd>${escapeHTML(v.make)} ${escapeHTML(v.model)} · ${v.year}</dd></div>
      <div><dt>VIN</dt><dd class="mono-sm">${escapeHTML(v.vin)}</dd></div>
      <div><dt>Location</dt><dd>${escapeHTML(v.city)}, ${escapeHTML(v.state)}</dd></div>
      <div><dt>Coordinates</dt><dd class="mono-sm">${fmtCoord(v.lat)}, ${fmtCoord(v.lng)}</dd></div>
      <div><dt>Speed / heading</dt><dd>${Number(v.speed) || 0} mph · ${v.heading}°</dd></div>
      <div><dt>Odometer</dt><dd>${Number(v.odometer).toLocaleString()} mi</dd></div>
      <div><dt>Fuel</dt><dd>${v.fuel}%</dd></div>
      <div><dt>Last seen</dt><dd>${fmtTime(v.lastSeen)} · ${relTime(v.lastSeen)}</dd></div>
    </dl>
    <div class="detail-plot" aria-hidden="true">
      <span class="detail-plot-pin"></span>
      <span class="detail-plot-axis detail-plot-axis--x">lng ${fmtCoord(v.lng)}</span>
      <span class="detail-plot-axis detail-plot-axis--y">lat ${fmtCoord(v.lat)}</span>
    </div>
    <p class="detail-plot-caption label">Relative position · continental US bounds</p>
    <div class="dialog-form">
      <div class="field">
        <label for="dialogStatus">Fleet status</label>
        <select class="select" id="dialogStatus">
          ${['active', 'idle', 'offline', 'maintenance'].map(s => `<option value="${s}"${s === v.status ? ' selected' : ''}>${statusLabel(s)}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label for="dialogNote">Dispatch note (optional)</label>
        <textarea class="textarea" id="dialogNote" rows="3" placeholder="e.g. Driver called in - check rear tire pressure."></textarea>
      </div>
      <p class="label">Raw record · <a class="text-link" href="/api/vehicles/${v.id}" target="_blank" rel="noopener">/api/vehicles/${v.id} ↗</a></p>
    </div>`;

  dialog.showModal();
  const plot = dialogBody.querySelector('.detail-plot');
  if (plot) {
    plot.style.setProperty('--px', `${px}%`);
    plot.style.setProperty('--py', `${py}%`);
  }
  $('#dialogStatus')?.focus();
}

async function queueOrSend(item) {
  try {
    if (item.kind === 'patch') await patchJSON(`/api/vehicles/${item.id}`, item.payload);
    else await postJSON('/api/actions', item.payload);
    return true;
  } catch (error) {
    state.pending.push({ ...item, queuedAt: Date.now(), reason: error.message });
    saveQueue();
    return false;
  }
}

async function flushQueue() {
  if (state.pending.length === 0) return;
  const remaining = [];
  for (const item of state.pending) {
    try {
      if (item.kind === 'patch') await patchJSON(`/api/vehicles/${item.id}`, item.payload);
      else await postJSON('/api/actions', item.payload);
    } catch {
      remaining.push(item);
    }
  }
  state.pending = remaining;
  saveQueue();
  if (remaining.length === 0) toast('Queued actions synced', 'ok');
}

async function saveDispatch(event) {
  event.preventDefault();
  const id = state.selectedId;
  const vehicle = state.vehicles.get(id);
  if (!vehicle) return;
  const status = $('#dialogStatus')?.value;
  const note = $('#dialogNote')?.value.trim();
  let queued = false;

  if (status && status !== vehicle.status) {
    const ok = await queueOrSend({ kind: 'patch', id, payload: { status } });
    if (ok) {
      state.vehicles.set(id, { ...vehicle, status });
      renderAll();
    } else queued = true;
  }
  if (note) {
    const ok = await queueOrSend({
      kind: 'action',
      payload: { type: 'dispatch-note', vehicleId: id, plate: vehicle.plate, note, sentAt: new Date().toISOString() },
    });
    if (!ok) queued = true;
  }

  toast(queued ? 'API unreachable - dispatch queued locally' : 'Dispatch saved', queued ? 'warn' : 'ok');
  if (!queued && note) $('#dialogNote').value = '';
  dialog.close();
}

/* ---------- events ---------- */

function renderAll() {
  renderTable();
  renderStats();
}

function setConnection(stateName) {
  state.connection = stateName;
  if (!connectionBadge) return;
  const map = {
    live: ['badge--live', 'Live'],
    reconnecting: ['badge--idle', 'Reconnecting'],
    offline: ['badge--offline', 'Offline'],
    closed: ['badge--offline', 'Closed'],
    connecting: ['badge--muted', 'Connecting'],
  };
  const [cls, text] = map[stateName] || map.connecting;
  connectionBadge.className = `badge ${cls}`;
  connectionBadge.innerHTML = `<span class="dot" aria-hidden="true"></span>${text}`;
}

const stream = createFleetStream({
  onConnection: setConnection,
  onPosition(v) {
    state.events += 1;
    const prev = state.vehicles.get(v.id) || {};
    state.vehicles.set(v.id, { ...prev, ...v });
    addFeedItem(v);
    const row = rowsEl.querySelector(`tr[data-id="${v.id}"]`);
    if (row) {
      row.innerHTML = rowCells(state.vehicles.get(v.id));
      flashRow(v.id);
    }
    renderStats();
    if (feedClock) feedClock.textContent = `SSE · ${fmtTime(v.timestamp)}`;
  },
  onStatus(v) {
    const prev = state.vehicles.get(v.id);
    if (prev) state.vehicles.set(v.id, { ...prev, status: v.status });
    renderStats();
    renderTable();
  },
});

document.addEventListener('click', event => {
  const sortBtn = event.target.closest('[data-sort]');
  if (sortBtn) {
    const key = sortBtn.dataset.sort;
    if (state.sortKey === key) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
    else { state.sortKey = key; state.sortDir = 'asc'; }
    state.page = 1;
    document.querySelectorAll('.th-sort').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.sort === key);
      btn.querySelector('.sort-mark').textContent = btn.dataset.sort === key ? (state.sortDir === 'asc' ? '↑' : '↓') : '';
    });
    document.querySelectorAll('.fleet-table thead th').forEach(th => th.removeAttribute('aria-sort'));
    sortBtn.closest('th')?.setAttribute('aria-sort', state.sortDir === 'asc' ? 'ascending' : 'descending');
    renderTable();
    return;
  }

  const chip = event.target.closest('.dash-filters [data-status]');
  if (chip) {
    state.filterStatus = chip.dataset.status;
    state.page = 1;
    document.querySelectorAll('.dash-filters .chip').forEach(c => {
      const on = c === chip;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', String(on));
    });
    renderTable();
    return;
  }

  if (event.target.closest('[data-reset]')) {    state.filterStatus = 'all';
    state.filterText = '';
    if (searchEl) searchEl.value = '';
    document.querySelectorAll('.dash-filters .chip').forEach(c => {
      const on = c.dataset.status === 'all';
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', String(on));
    });
    renderTable();
    return;
  }

  const openBtn = event.target.closest('[data-open]');
  if (openBtn) { openVehicle(openBtn.dataset.open); return; }

  if (event.target.closest('[data-retry]')) { boot(); return; }

  const row = event.target.closest('#fleetRows tr[data-id]');
  if (row) { openVehicle(row.dataset.id); return; }
});

searchEl?.addEventListener('input', debounce(event => {
  state.filterText = event.target.value;
  state.page = 1;
  renderTable();
}, 140));

pageSizeEl?.addEventListener('change', () => {
  state.pageSize = Number(pageSizeEl.value) || 50;
  state.page = 1;
  renderTable();
});

prevBtn?.addEventListener('click', () => { if (state.page > 1) { state.page -= 1; renderTable(); } });
nextBtn?.addEventListener('click', () => { state.page += 1; renderTable(); });

pauseBtn?.addEventListener('click', () => {
  state.paused = !state.paused;
  if (state.paused) stream.pause(); else stream.resume();
  pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
  pauseBtn.setAttribute('aria-pressed', String(state.paused));
  toast(state.paused ? 'Feed paused - stream stays connected' : 'Feed resumed', state.paused ? 'warn' : 'ok');
});

clearFeedBtn?.addEventListener('click', () => {
  feedEl.innerHTML = '<div class="empty-state"><span class="empty-title">Feed cleared</span><span>Waiting for the next position event.</span></div>';
});

dispatchForm?.addEventListener('submit', saveDispatch);
dispatchClose?.addEventListener('click', () => dialog.close());
dialog?.addEventListener('close', () => { state.selectedId = null; });

exportBtn?.addEventListener('click', () => {
  const list = filtered();
  const head = ['id', 'plate', 'driver', 'status', 'city', 'state', 'lat', 'lng', 'speed', 'odometer', 'fuel'];
  const csv = [head.join(','), ...list.map(v => head.map(key => `"${String(v[key] ?? '').replaceAll('"', '""')}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `fleet-vehicles-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
  toast(`Exported ${list.length} vehicles`, 'ok');
});

setInterval(() => {
  feedEl?.querySelectorAll('[data-rel]').forEach(el => {
    const item = el.closest('[data-ts]');
    if (item) el.textContent = relTime(item.dataset.ts);
  });
}, 1000);

setInterval(flushQueue, 20000);
window.addEventListener('online', flushQueue);
saveQueue();

/* ---------- boot ---------- */

async function boot() {
  try {
    const body = await getJSON('/api/vehicles?limit=400');
    for (const v of body.data) state.vehicles.set(v.id, v);
    renderAll();
  } catch (error) {
    rowsEl.innerHTML = `<tr><td colspan="8"><div class="empty-state"><span class="empty-title">Fleet unavailable</span><span>${escapeHTML(error.message)}. Start the server and reload.</span><button class="btn btn-ghost btn-sm" type="button" data-retry>Retry</button></div></td></tr>`;
    toast(`Could not load vehicles: ${error.message}`, 'bad');
  }
}

boot();
