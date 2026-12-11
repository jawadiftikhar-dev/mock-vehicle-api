import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VehicleStore } from '../server/data.js';
import { SseHub } from '../server/sse.js';
import { ActionLog } from '../server/actions.js';
import { createApp } from '../server/app.js';
import { loadConfig, ROOT } from '../server/config.js';
import { generateVehicles } from '../scripts/generate-vehicles.js';

async function withServer(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fleet-api-'));
  const file = path.join(dir, 'vehicles.json');
  fs.writeFileSync(file, JSON.stringify(generateVehicles({ count: 40 })));
  const store = new VehicleStore(file, { flushDelayMs: 5 }).init();
  const hub = new SseHub({ heartbeatMs: 0 });
  const actions = new ActionLog();
  const config = loadConfig({ port: 0, host: '127.0.0.1', publicDir: path.join(ROOT, 'public'), dataFile: file });
  const app = createApp({ config, store, hub, actions, root: ROOT });
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${app.address().port}`;
  try {
    await fn({ base, store, hub, actions });
  } finally {
    hub.closeAll();
    store.close();
    await new Promise(resolve => app.close(resolve));
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('GET /api/health reports a healthy service', () => withServer(async ({ base }) => {
  const res = await fetch(`${base}/api/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.dataset.total, 40);
  assert.equal(typeof body.uptimeSeconds, 'number');
}));

test('GET /api/vehicles returns an envelope with metadata', () => withServer(async ({ base }) => {
  const res = await fetch(`${base}/api/vehicles?limit=5&page=2`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.length, 5);
  assert.equal(body.meta.dataset, 40);
  assert.equal(body.meta.page, 2);
  assert.equal(body.meta.limit, 5);
}));

test('GET /vehicles keeps the legacy bare-array contract', () => withServer(async ({ base }) => {
  const res = await fetch(`${base}/vehicles?_limit=3`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-total-count'), '40');
  const body = await res.json();
  assert.ok(Array.isArray(body));
  assert.equal(body.length, 3);
}));

test('invalid query parameters return 400 with details', () => withServer(async ({ base }) => {
  const res = await fetch(`${base}/api/vehicles?status=spaceship&sort=nope`);
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, 'Invalid query');
  assert.equal(body.details.length, 2);
}));

test('GET /api/vehicles/:id returns one vehicle or 404', () => withServer(async ({ base }) => {
  const ok = await fetch(`${base}/api/vehicles/1`);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).data.id, 1);

  const missing = await fetch(`${base}/api/vehicles/99999`);
  assert.equal(missing.status, 404);
}));

test('PATCH /api/vehicles/:id updates the status and rejects junk', () => withServer(async ({ base }) => {
  const res = await fetch(`${base}/api/vehicles/2`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'maintenance' }),
  });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).data.status, 'maintenance');

  const bad = await fetch(`${base}/api/vehicles/2`, { method: 'PATCH', body: 'not json' });
  assert.equal(bad.status, 400);
}));

test('actions can be posted, listed and cleared', () => withServer(async ({ base }) => {
  const post = await fetch(`${base}/api/actions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'dispatch-note', vehicleId: 3 }),
  });
  assert.equal(post.status, 202);
  const created = await post.json();
  assert.equal(created.ok, true);

  const list = await (await fetch(`${base}/api/actions`)).json();
  assert.equal(list.total, 1);
  assert.equal(list.data[0].vehicleId, 3);

  const cleared = await (await fetch(`${base}/api/actions`, { method: 'DELETE' })).json();
  assert.equal(cleared.removed, 1);
}));

test('POST /api/stream/emit broadcasts a synthetic event', () => withServer(async ({ base }) => {
  const res = await fetch(`${base}/api/stream/emit`, { method: 'POST' });
  assert.equal(res.status, 202);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.ok(body.event.id >= 1);
}));

test('the SSE stream opens with a connected preamble', () => withServer(async ({ base }) => {
  const controller = new AbortController();
  const res = await fetch(`${base}/api/positions`, { signal: controller.signal });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const reader = res.body.getReader();
  const { value } = await reader.read();
  const text = new TextDecoder().decode(value);
  assert.match(text, /retry: 3000/);
  assert.match(text, /connected/);
  controller.abort();
}));

test('unknown routes return a JSON 404', () => withServer(async ({ base }) => {
  const res = await fetch(`${base}/definitely-not-a-page`);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, 'Not found');
}));
