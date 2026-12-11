/* Static demo API used when the site is deployed to GitHub Pages (no Node
   server). It answers GET requests from a bundled fleet snapshot so every
   data view still works, and refuses mutations with a clear message. */

const STATUSES = ['active', 'idle', 'offline', 'maintenance'];
const SORTABLE = ['id', 'plate', 'driver', 'status', 'lat', 'lng', 'speed', 'heading', 'city', 'state', 'odometer', 'fuel', 'lastSeen'];
const API_PATH = /^\/(api(\/|$)|vehicles(\/|$|\?)|positions(\?|$)|actions(\?|$))/;

let cache = null;

export function isApiPath(path) {
  return API_PATH.test(path);
}

function demoBase() {
  return new URL('demo/', document.baseURI);
}

export function loadDemoData() {
  if (!cache) {
    cache = fetch(new URL('vehicles.json', demoBase()))
      .then(res => {
        if (!res.ok) throw new Error('The bundled demo dataset is missing');
        return res.json();
      })
      .then(body => (Array.isArray(body) ? body : body.vehicles))
      .catch(error => {
        cache = null;
        throw error;
      });
  }
  return cache;
}

function json(body, status = 200, headers = {}) {
  const statusText = { 200: 'OK', 202: 'Accepted', 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found' }[status] || '';
  return new Response(JSON.stringify(body, null, 2), {
    status,
    statusText,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const positive = (value, fallback) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

function queryVehicles(vehicles, params, { legacy = false } = {}) {
  const status = params.get('status');
  const needle = (params.get('q') || '').trim().toLowerCase();
  const sort = SORTABLE.includes(params.get(legacy ? '_sort' : 'sort')) ? params.get(legacy ? '_sort' : 'sort') : 'id';
  const order = params.get(legacy ? '_order' : 'order') === 'desc' ? -1 : 1;

  let rows = vehicles.filter(v => !status || status === 'all' || v.status === status);
  if (needle) {
    rows = rows.filter(v => String(v.id) === needle ||
      [v.plate, v.driver, v.status, v.city, v.state, v.vin, v.type, v.make, v.model]
        .some(value => String(value || '').toLowerCase().includes(needle)));
  }

  rows = rows.slice().sort((a, b) => {
    const av = a[sort];
    const bv = b[sort];
    const cmp = typeof av === 'number' && typeof bv === 'number'
      ? av - bv
      : String(av).localeCompare(String(bv), undefined, { sensitivity: 'base' });
    return cmp !== 0 ? cmp * order : a.id - b.id;
  });

  const limit = clamp(positive(params.get(legacy ? '_limit' : 'limit'), legacy ? vehicles.length : 25), 1, vehicles.length);
  const pages = Math.max(1, Math.ceil(rows.length / limit));
  const page = clamp(positive(params.get(legacy ? '_page' : 'page'), 1), 1, pages);
  const start = (page - 1) * limit;

  return {
    rows: rows.slice(start, start + limit),
    meta: {
      total: rows.length,
      dataset: vehicles.length,
      page,
      limit,
      pages,
      sort,
      order: order === -1 ? 'desc' : 'asc',
      status: status && status !== 'all' ? status : null,
      q: needle || null,
    },
  };
}

function computeStats(vehicles) {
  const byStatus = Object.fromEntries(STATUSES.map(status => [status, 0]));
  let speedSum = 0;
  let moving = 0;
  let miles = 0;
  const cities = new Set();
  const states = new Set();
  for (const v of vehicles) {
    byStatus[v.status] = (byStatus[v.status] || 0) + 1;
    if (v.speed > 0) { speedSum += v.speed; moving += 1; }
    miles += v.odometer || 0;
    cities.add(v.city);
    states.add(v.state);
  }
  return {
    total: vehicles.length,
    byStatus,
    avgSpeed: moving ? Number((speedSum / moving).toFixed(1)) : 0,
    moving,
    cities: cities.size,
    states: states.size,
    totalMiles: miles,
    updatedAt: null,
  };
}

/** Response-compatible implementation of the read-only API surface. */
export async function demoResponse(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const url = new URL(path, 'http://demo.invalid');
  const vehicles = await loadDemoData();

  if (url.pathname === '/api/positions' || url.pathname === '/positions') {
    return new Response(': static demo stream - run the project locally for live events\n\n', {
      status: 200,
      headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
    });
  }

  if (method !== 'GET') {
    return json({ error: 'Static GitHub Pages demo: mutations are disabled. Run the project locally for a live API.' }, 403);
  }

  if (url.pathname === '/api/openapi.json') {
    const res = await fetch(new URL('openapi.json', demoBase()));
    if (!res.ok) return json({ error: 'OpenAPI document not bundled' }, 404);
    return new Response(await res.text(), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  }

  if (url.pathname === '/api' || url.pathname === '/api/') {
    return json({
      name: 'Mock Vehicle API (static demo)',
      version: '1.0.0',
      demo: true,
      note: 'Read-only snapshot served by GitHub Pages.',
      endpoints: ['/api/vehicles', '/api/vehicles/:id', '/api/stats', '/api/health', '/api/actions', '/api/positions', '/api/openapi.json'],
    });
  }

  if (url.pathname === '/api/vehicles' || url.pathname === '/vehicles') {
    const legacy = url.pathname === '/vehicles';
    const result = queryVehicles(vehicles, url.searchParams, { legacy });
    if (legacy) return json(result.rows, 200, { 'X-Total-Count': String(result.meta.total) });
    return json({ data: result.rows, meta: result.meta });
  }

  const match = url.pathname.match(/^\/(?:api\/)?vehicles\/(\d+)$/);
  if (match) {
    const vehicle = vehicles.find(v => v.id === Number(match[1]));
    return vehicle ? json({ data: vehicle }) : json({ error: `Vehicle ${match[1]} not found` }, 404);
  }

  if (url.pathname === '/api/stats') {
    return json({ data: computeStats(vehicles), statuses: STATUSES });
  }

  if (url.pathname === '/api/health') {
    return json({
      status: 'ok',
      service: 'mockvehicle-api-platform (static demo)',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(performance.now() / 1000),
      dataset: { total: vehicles.length, updatedAt: null },
      stream: { clients: 1, eventsSent: 0 },
      node: 'static demo',
    });
  }

  if (url.pathname === '/api/actions' || url.pathname === '/actions') {
    return json({ data: [], total: 0 });
  }

  return json({ error: 'Not found in the static demo' }, 404);
}
