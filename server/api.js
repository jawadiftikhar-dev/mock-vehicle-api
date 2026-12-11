import fs from 'node:fs';
import path from 'node:path';
import { STATUSES, SORTABLE_FIELDS } from './data.js';

const JSON_TYPE = 'application/json; charset=utf-8';

export function sendJson(res, status, body, headers = {}) {
  const payload = JSON.stringify(body, null, 2);
  res.writeHead(status, {
    'Content-Type': JSON_TYPE,
    'Content-Length': Buffer.byteLength(payload),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    ...headers,
  });
  res.end(payload);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) {
        reject(Object.assign(new Error('Payload too large'), { status: 413 }));
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve(null);
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function intParam(value, fallback, { min = 1, max = 400 } = {}) {
  if (value == null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

/** Shared query parsing for /api/vehicles and the legacy /vehicles alias. */
export function parseVehicleQuery(searchParams, { legacy = false } = {}) {
  const errors = [];
  const status = searchParams.get('status');
  if (status && status !== 'all' && !STATUSES.includes(status)) {
    errors.push(`status must be one of: all, ${STATUSES.join(', ')}`);
  }

  const sort = searchParams.get(legacy ? '_sort' : 'sort') || 'id';
  if (!SORTABLE_FIELDS.includes(sort)) {
    errors.push(`sort must be one of: ${SORTABLE_FIELDS.join(', ')}`);
  }

  const order = searchParams.get(legacy ? '_order' : 'order') || 'asc';
  if (!['asc', 'desc'].includes(order)) errors.push('order must be asc or desc');

  const page = intParam(searchParams.get(legacy ? '_page' : 'page'), 1, { min: 1, max: 100000 });
  if (page == null) errors.push('page must be a positive integer');

  const limit = intParam(searchParams.get(legacy ? '_limit' : 'limit'), legacy ? 400 : 25, { min: 1, max: 400 });
  if (limit == null) errors.push('limit must be an integer between 1 and 400');

  return {
    errors,
    query: {
      status: status === 'all' ? undefined : status || undefined,
      q: searchParams.get('q') || undefined,
      sort,
      order,
      page: page || 1,
      limit: limit || 25,
    },
  };
}

/**
 * REST API for the fleet. Returns true when it handled the request, so the
 * HTTP server can fall through to static files otherwise.
 */
export async function handleApi(req, res, url, context) {
  const { store, hub, actions, config } = context;
  const { pathname, searchParams } = url;
  const method = req.method;

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    });
    res.end();
    return true;
  }

  // --- Server-Sent Events ---
  if (pathname === '/api/positions' || pathname === '/positions') {
    if (method !== 'GET') return sendJson(res, 405, { error: 'Use GET for the event stream' }, { Allow: 'GET' }), true;
    hub.add(req, res);
    return true;
  }

  // --- Root descriptor ---
  if (pathname === '/api' || pathname === '/api/') {
    sendJson(res, 200, {
      name: 'Mock Vehicle API',
      version: config.version,
      description: 'A zero-dependency mock fleet API with a live SSE position stream.',
      endpoints: [
        { method: 'GET', path: '/api/vehicles', description: 'Paginated, filterable vehicle list' },
        { method: 'GET', path: '/api/vehicles/:id', description: 'One vehicle' },
        { method: 'PATCH', path: '/api/vehicles/:id', description: 'Update status or telemetry' },
        { method: 'GET', path: '/api/stats', description: 'Fleet aggregates' },
        { method: 'GET', path: '/api/health', description: 'Service health and uptime' },
        { method: 'GET', path: '/api/positions', description: 'SSE position stream' },
        { method: 'GET', path: '/api/actions', description: 'Recent dispatch actions' },
        { method: 'POST', path: '/api/actions', description: 'Queue a dispatch action' },
        { method: 'DELETE', path: '/api/actions', description: 'Clear the action log' },
        { method: 'POST', path: '/api/stream/emit', description: 'Broadcast one synthetic position event' },
      ],
      legacy: ['/vehicles', '/vehicles/:id', '/positions', '/actions'],
    });
    return true;
  }

  // --- Vehicles collection ---
  if (pathname === '/api/vehicles' || pathname === '/vehicles') {
    if (method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET' }), true;
    const legacy = pathname === '/vehicles';
    const { errors, query } = parseVehicleQuery(searchParams, { legacy });
    if (errors.length) return sendJson(res, 400, { error: 'Invalid query', details: errors }), true;
    const result = store.list(query);
    if (legacy) {
      return sendJson(res, 200, result.data, { 'X-Total-Count': String(result.meta.total) }), true;
    }
    sendJson(res, 200, result);
    return true;
  }

  // --- Single vehicle ---
  const vehicleMatch = pathname.match(/^\/(?:api\/)?vehicles\/(\d+)$/);
  if (vehicleMatch) {
    const id = Number(vehicleMatch[1]);
    const vehicle = store.get(id);
    if (!vehicle) return sendJson(res, 404, { error: `Vehicle ${id} not found` }), true;

    if (method === 'GET') {
      sendJson(res, 200, { data: vehicle }, { 'Access-Control-Allow-Origin': '*' });
      return true;
    }
    if (method === 'PATCH') {
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return sendJson(res, 400, { error: 'Body must be a JSON object' }), true;
      }
      const updated = store.update(id, body);
      if (!updated) return sendJson(res, 400, { error: 'No valid fields to update' }), true;
      sendJson(res, 200, { data: updated });
      return true;
    }
    return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET, PATCH' }), true;
  }

  // --- Stats ---
  if (pathname === '/api/stats') {
    if (method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET' }), true;
    sendJson(res, 200, { data: store.stats(), statuses: STATUSES });
    return true;
  }

  // --- Health ---
  if (pathname === '/api/health') {
    if (method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET' }), true;
    sendJson(res, 200, {
      status: 'ok',
      service: 'mockvehicle-api-platform',
      version: config.version,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      dataset: { total: store.size, updatedAt: store.updatedAt },
      stream: { clients: hub.size, eventsSent: hub.eventsSent },
      node: process.version,
    });
    return true;
  }

  // --- Actions ---
  if (pathname === '/api/actions' || pathname === '/actions') {
    if (method === 'GET') {
      sendJson(res, 200, { data: actions.list(), total: actions.entries.length });
      return true;
    }
    if (method === 'POST') {
      const body = await readBody(req);
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return sendJson(res, 400, { error: 'Body must be a JSON object' }), true;
      }
      const entry = actions.add(body);
      sendJson(res, 202, { ok: true, action: entry });
      return true;
    }
    if (method === 'DELETE') {
      const removed = actions.clear();
      sendJson(res, 200, { ok: true, removed });
      return true;
    }
    return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET, POST, DELETE' }), true;
  }

  // --- Emit a synthetic stream event (handy for demos and tests) ---
  if (pathname === '/api/stream/emit') {
    if (method !== 'POST') return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'POST' }), true;
    const vehicle = store.tick();
    if (!vehicle) return sendJson(res, 503, { error: 'No vehicles in the dataset' }), true;
    const id = Date.now();
    const event = {
      id: vehicle.id,
      plate: vehicle.plate,
      driver: vehicle.driver,
      status: vehicle.status,
      lat: vehicle.lat,
      lng: vehicle.lng,
      speed: vehicle.speed,
      heading: vehicle.heading,
      city: vehicle.city,
      state: vehicle.state,
      timestamp: vehicle.lastSeen,
      sequence: id,
    };
    const delivered = hub.broadcast('position', event, id);
    sendJson(res, 202, { ok: true, delivered, event });
    return true;
  }

  // --- OpenAPI document ---
  if (pathname === '/api/openapi.json') {
    if (method !== 'GET') return sendJson(res, 405, { error: 'Method not allowed' }, { Allow: 'GET' }), true;
    try {
      const spec = fs.readFileSync(path.join(context.root, 'docs', 'openapi.json'), 'utf8');
      res.writeHead(200, { 'Content-Type': JSON_TYPE, 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' });
      res.end(spec);
    } catch {
      sendJson(res, 404, { error: 'OpenAPI document not found' });
    }
    return true;
  }

  return false;
}
