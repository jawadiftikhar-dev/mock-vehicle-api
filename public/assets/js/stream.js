/* SSE console: live event log with filters, pause, emit and health stats. */
import { getJSON, postJSON, escapeHTML, fmtCoord, fmtTime, statusLabel } from './api-client.js';
import { createFleetStream } from './stream-client.js';
import { highlightJSON } from './json.js';

const logEl = document.querySelector('#streamLog');
const badge = document.querySelector('#streamBadge');
const pauseBtn = document.querySelector('#streamPause');
const emitBtn = document.querySelector('#streamEmit');
const clearBtn = document.querySelector('#streamClear');
const autoscrollEl = document.querySelector('#streamAutoscroll');
const receivedEl = document.querySelector('#statReceived');
const rateEl = document.querySelector('#statRate');
const clientsEl = document.querySelector('#statClients');
const lastEl = document.querySelector('#statLast');
const footEl = document.querySelector('#streamFoot');
const toastStack = document.querySelector('#toastStack');

const MAX_EVENTS = 100;
const state = { events: [], filter: 'all', paused: false, received: 0, filterCount: 0 };

function toast(message, kind = '') {
  const el = document.createElement('div');
  el.className = `toast${kind ? ` toast--${kind}` : ''}`;
  el.textContent = message;
  toastStack.appendChild(el);
  setTimeout(() => { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 260); }, 2400);
}

function setBadge(kind, text) {
  const map = { live: 'badge--live', reconnecting: 'badge--idle', offline: 'badge--offline', closed: 'badge--offline', connecting: 'badge--muted' };
  badge.className = `badge ${map[kind] || map.connecting}`;
  badge.innerHTML = `<span class="dot" aria-hidden="true"></span>${text}`;
}

function eventSummary(type, data) {
  if (type === 'position') {
    return `${escapeHTML(data.plate)} · ${escapeHTML(data.city || '')}, ${escapeHTML(data.state || '')} · ${fmtCoord(data.lat)}, ${fmtCoord(data.lng)} · ${data.speed || 0} mph`;
  }
  return `${escapeHTML(data.plate)} · status → ${escapeHTML(statusLabel(data.status))}`;
}

function eventNode(entry) {
  const details = document.createElement('details');
  details.className = `stream-event stream-event--${entry.type}`;
  details.dataset.type = entry.type;
  details.innerHTML = `
    <summary class="stream-event-summary">
      <span class="stream-event-time">${fmtTime(entry.at)}</span>
      <span class="stream-event-type">${entry.type}</span>
      <span class="stream-event-main">${eventSummary(entry.type, entry.data)}</span>
      <span class="stream-event-seq">#${entry.data.sequence ?? '–'}</span>
    </summary>
    <div class="stream-event-raw">
      <pre class="json-block">${highlightJSON(entry.data)}</pre>
    </div>`;
  return details;
}

function render() {
  const visible = state.events.filter(e => state.filter === 'all' || e.type === state.filter);
  if (visible.length === 0) {
    logEl.innerHTML = '<div class="empty-state"><span class="empty-title">Waiting for events</span><span>A position event arrives every few seconds.</span></div>';
    return;
  }
  const frag = document.createDocumentFragment();
  for (const entry of visible) frag.appendChild(eventNode(entry));
  logEl.replaceChildren(frag);
  if (autoscrollEl?.checked) logEl.scrollTop = logEl.scrollHeight;
}

function pushEvent(type, data) {
  if (state.paused) return;
  state.received += 1;
  state.events.push({ type, data, at: data.timestamp || new Date().toISOString() });
  if (state.events.length > MAX_EVENTS) state.events.shift();
  if (receivedEl) receivedEl.textContent = String(state.received);
  if (lastEl) lastEl.textContent = fmtTime(data.timestamp);
  if (footEl) footEl.textContent = `last ${type} · ${fmtTime(data.timestamp)}`;
  render();
  updateRate();
}

function updateRate() {
  const cutoff = Date.now() - 60000;
  const recent = state.events.filter(e => new Date(e.at).getTime() >= cutoff).length;
  if (rateEl) rateEl.textContent = String(recent);
}

let stream = null;
function connect() {
  stream = createFleetStream({
    onConnection(kind) {
      const labels = { live: 'Live', reconnecting: 'Reconnecting', offline: 'Offline', closed: 'Disconnected', connecting: 'Connecting' };
      setBadge(kind, labels[kind] || kind);
    },
    onPosition: data => pushEvent('position', data),
    onStatus: data => pushEvent('status', data),
  });
}
connect();

pauseBtn.addEventListener('click', () => {
  state.paused = !state.paused;
  if (state.paused) stream.pause(); else stream.resume();
  pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
  pauseBtn.setAttribute('aria-pressed', String(state.paused));
  toast(state.paused ? 'Console paused - stream stays connected' : 'Console resumed', state.paused ? 'warn' : 'ok');
});

clearBtn.addEventListener('click', () => {
  state.events = [];
  render();
  toast('Console cleared', 'ok');
});

emitBtn.addEventListener('click', async () => {
  emitBtn.disabled = true;
  try {
    const body = await postJSON('/api/stream/emit', {});
    toast(`Synthetic event emitted · ${body.delivered} client${body.delivered === 1 ? '' : 's'}`, 'ok');
  } catch (error) {
    toast(`Emit failed: ${error.message}`, 'bad');
  } finally {
    emitBtn.disabled = false;
  }
});

document.querySelectorAll('[data-event-filter]').forEach(chip => {
  chip.addEventListener('click', () => {
    state.filter = chip.dataset.eventFilter;
    document.querySelectorAll('[data-event-filter]').forEach(c => {
      const on = c === chip;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', String(on));
    });
    render();
  });
});

setInterval(updateRate, 5000);

async function refreshHealth() {
  try {
    const health = await getJSON('/api/health');
    if (clientsEl) clientsEl.textContent = String(health.stream.clients);
  } catch { /* health is best-effort */ }
}
refreshHealth();
setInterval(refreshHealth, 12000);

window.addEventListener('beforeunload', () => stream?.close());
