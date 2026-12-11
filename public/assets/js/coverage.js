/* Coverage plot: vehicles placed by lat/lng, with a city register. */
import { getJSON, escapeHTML, fmtCoord, statusClass, statusLabel } from './api-client.js';

const plotEl = document.querySelector('#coveragePlot');
const dotsEl = document.querySelector('#plotDots');
const cityListEl = document.querySelector('#cityList');
const cityCountEl = document.querySelector('#cityCount');
const cityHintEl = document.querySelector('#cityHint');
const plotNoteEl = document.querySelector('#plotNote');

const LNG_MIN = -125;
const LNG_MAX = -66;
const LAT_MIN = 24.5;
const LAT_MAX = 49.5;

const state = {
  vehicles: [],
  status: 'all',
  city: null,
};

const x = lng => ((lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * 100;
const y = lat => ((LAT_MAX - lat) / (LAT_MAX - LAT_MIN)) * 100;

function setText(name, value) {
  const el = document.querySelector(`[data-cov="${name}"]`);
  if (el) el.textContent = value;
}

function cityGroups() {
  const groups = new Map();
  for (const v of state.vehicles) {
    const key = `${v.city}|${v.state}`;
    if (!groups.has(key)) groups.set(key, { city: v.city, state: v.state, total: 0, active: 0 });
    const g = groups.get(key);
    g.total += 1;
    if (v.status === 'active') g.active += 1;
  }
  return [...groups.values()].sort((a, b) => b.total - a.total || a.city.localeCompare(b.city));
}

function renderCities() {
  const groups = cityGroups();
  const max = Math.max(...groups.map(g => g.total), 1);
  if (cityCountEl) cityCountEl.textContent = `${groups.length} cities`;
  cityListEl.innerHTML = groups.map(g => `
    <button class="city-row${state.city === g.city ? ' is-selected' : ''}" type="button" data-city="${escapeHTML(g.city)}" aria-pressed="${state.city === g.city}">
      <span class="city-name">${escapeHTML(g.city)} <span class="city-state mono">${escapeHTML(g.state)}</span></span>
      <span class="city-bar" aria-hidden="true"><span data-width="${Math.round((g.total / max) * 100)}"></span></span>
      <span class="city-count mono">${g.total}</span>
    </button>`).join('');
  cityListEl.querySelectorAll('.city-bar [data-width]').forEach(bar => {
    bar.style.width = `${bar.dataset.width}%`;
  });
}

function renderDots() {
  const visible = state.vehicles.filter(v =>
    (state.status === 'all' || v.status === state.status) &&
    (!state.city || v.city === state.city));
  dotsEl.innerHTML = visible.map(v => {
    const title = `${v.plate} · ${v.city}, ${v.state} · ${statusLabel(v.status)} · ${fmtCoord(v.lat)}, ${fmtCoord(v.lng)}`;
    return `<span class="plot-dot plot-dot--${statusClass(v.status)}" data-x="${x(v.lng).toFixed(2)}" data-y="${y(v.lat).toFixed(2)}" title="${escapeHTML(title)}"></span>`;
  }).join('');
  dotsEl.querySelectorAll('.plot-dot').forEach(dot => {
    dot.style.setProperty('--x', `${dot.dataset.x}%`);
    dot.style.setProperty('--y', `${dot.dataset.y}%`);
  });
  if (plotNoteEl) plotNoteEl.textContent = `${visible.length} plotted${state.city ? ` · ${state.city}` : ''}${state.status !== 'all' ? ` · ${state.status}` : ''}`;
  if (cityHintEl) cityHintEl.textContent = state.city ? `Isolating ${state.city} · click again to clear` : 'Select a city to isolate it';
}

function renderAll() {
  renderCities();
  renderDots();
}

document.addEventListener('click', event => {
  const chip = event.target.closest('[data-cov-status]');
  if (chip) {
    state.status = chip.dataset.covStatus;
    document.querySelectorAll('[data-cov-status]').forEach(c => {
      const on = c === chip;
      c.classList.toggle('is-active', on);
      c.setAttribute('aria-pressed', String(on));
    });
    renderDots();
    return;
  }
  const city = event.target.closest('[data-city]');
  if (city) {
    state.city = state.city === city.dataset.city ? null : city.dataset.city;
    renderAll();
  }
});

async function boot() {
  try {
    const body = await getJSON('/api/vehicles?limit=400');
    state.vehicles = body.data;
    setText('total', state.vehicles.length);
    setText('cities', new Set(state.vehicles.map(v => v.city)).size);
    setText('states', new Set(state.vehicles.map(v => v.state)).size);
    setText('active', state.vehicles.filter(v => v.status === 'active').length);
    if (plotEl) plotEl.setAttribute('aria-label', `Coordinate plot of ${state.vehicles.length} mock vehicles across the continental United States`);
    renderAll();
  } catch (error) {
    dotsEl.innerHTML = `<p class="empty-state">Plot unavailable: ${escapeHTML(error.message)}</p>`;
    cityListEl.innerHTML = `<div class="empty-state"><span class="empty-title">Register unavailable</span><span>${escapeHTML(error.message)}</span></div>`;
  }
}

boot();
