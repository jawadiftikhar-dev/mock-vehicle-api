import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { VehicleStore, STATUSES } from '../server/data.js';
import { generateVehicles } from '../scripts/generate-vehicles.js';

function tempStore(vehicles = generateVehicles({ count: 60 })) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fleet-store-'));
  const file = path.join(dir, 'vehicles.json');
  fs.writeFileSync(file, JSON.stringify(vehicles));
  const store = new VehicleStore(file, { flushDelayMs: 5 }).init();
  return { store, file, dir };
}

test('store loads a dataset and exposes vehicles by id', () => {
  const { store, dir } = tempStore();
  assert.equal(store.size, 60);
  assert.equal(store.get(1).id, 1);
  assert.equal(store.get(9999), null);
  store.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('list filters by status and search text', () => {
  const { store, dir } = tempStore();
  const target = store.all()[0];
  const byStatus = store.list({ status: target.status, limit: 400 });
  assert.ok(byStatus.data.length > 0);
  assert.ok(byStatus.data.every(v => v.status === target.status));

  const byPlate = store.list({ q: target.plate.slice(0, 5), limit: 400 });
  assert.ok(byPlate.data.some(v => v.id === target.id));
  store.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('list sorts, paginates and clamps the page', () => {
  const { store, dir } = tempStore();
  const first = store.list({ sort: 'plate', order: 'desc', limit: 10, page: 1 });
  assert.equal(first.data.length, 10);
  assert.equal(first.meta.limit, 10);
  assert.ok(first.data[0].plate.localeCompare(first.data[1].plate) >= 0);

  const beyond = store.list({ limit: 10, page: 9999 });
  assert.equal(beyond.meta.page, beyond.meta.pages);
  store.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('invalid sort field falls back to id', () => {
  const { store, dir } = tempStore();
  const result = store.list({ sort: 'not-a-field' });
  assert.equal(result.meta.sort, 'id');
  store.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('update applies valid fields and ignores unknown ones', () => {
  const { store, dir } = tempStore();
  const updated = store.update(1, { status: 'maintenance', speed: 0, nope: 'x' });
  assert.equal(updated.status, 'maintenance');
  assert.equal(updated.nope, undefined);
  assert.equal(store.update(9999, { status: 'idle' }), null);
  store.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('stats count every status and the whole fleet', () => {
  const { store, dir } = tempStore();
  const stats = store.stats();
  assert.equal(stats.total, 60);
  const sum = STATUSES.reduce((total, status) => total + stats.byStatus[status], 0);
  assert.equal(sum, 60);
  store.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('tick moves a vehicle and persists atomically', () => {
  const { store, file, dir } = tempStore();
  const moved = store.tick(() => 0.01);
  assert.ok(moved);
  store.close();
  const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(onDisk.length, 60);
  assert.equal(onDisk.find(v => v.id === moved.id).id, moved.id);
  fs.rmSync(dir, { recursive: true, force: true });
});
