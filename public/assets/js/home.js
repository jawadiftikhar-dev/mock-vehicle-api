import { getJSON, fmtNumber, fmtCompact, escapeHTML, statusClass, statusLabel, fmtCoord } from './api-client.js';

const tapeList = document.querySelector('[data-tape-list]');
const tapeFoot = document.querySelector('[data-tape-foot]');
const register = document.querySelector('[data-register]');

function setStat(name, value, title) {
  const el = register?.querySelector(`[data-stat="${name}"]`);
  if (!el) return;
  el.textContent = value;
  if (title) el.title = title;
}

function renderTape(vehicles) {
  if (!tapeList) return;
  tapeList.innerHTML = vehicles.map(v => `
    <li class="tape-row">
      <span class="tape-plate">${escapeHTML(v.plate)}</span>
      <span class="tape-place">${escapeHTML(v.city)}, ${escapeHTML(v.state)}</span>
      <span class="tape-coord">${fmtCoord(v.lat)}, ${fmtCoord(v.lng)}</span>
      <span class="badge badge--${statusClass(v.status)}">${escapeHTML(statusLabel(v.status))}</span>
    </li>`).join('');
}

async function load() {
  try {
    const [statsBody, vehiclesBody] = await Promise.all([
      getJSON('/api/stats'),
      getJSON('/api/vehicles?limit=4&sort=lastSeen&order=desc'),
    ]);
    const stats = statsBody.data;
    setStat('total', fmtNumber(stats.total), `${stats.total} vehicles`);
    setStat('active', fmtNumber(stats.byStatus.active), `${stats.byStatus.active} active vehicles`);
    setStat('cities', fmtNumber(stats.cities), `${stats.cities} cities`);
    setStat('miles', fmtCompact(stats.totalMiles), `${fmtNumber(stats.totalMiles)} total miles`);
    renderTape(vehiclesBody.data);
    if (tapeFoot) {
      tapeFoot.textContent = `Last register pull · ${vehiclesBody.meta.dataset} records · stream available at /api/positions`;
    }
  } catch (error) {
    if (tapeFoot) tapeFoot.textContent = `Register unavailable (${error.message}). Start the server and reload.`;
    if (tapeList) {
      tapeList.innerHTML = '<li class="tape-row tape-row--empty">No records returned. Is the API running?</li>';
    }
  }
}

load();
