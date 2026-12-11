import test from 'node:test';
import assert from 'node:assert/strict';
import { generateVehicles, createRandom, DEFAULT_SEED } from '../scripts/generate-vehicles.js';

test('same seed produces the same fleet', () => {
  const a = generateVehicles({ count: 50, seed: 42 });
  const b = generateVehicles({ count: 50, seed: 42 });
  assert.deepEqual(a, b);
});

test('different seeds produce different fleets', () => {
  const a = generateVehicles({ count: 20, seed: 1 });
  const b = generateVehicles({ count: 20, seed: 2 });
  assert.notDeepEqual(a, b);
});

test('generated fleet has unique ids, plates and VINs', () => {
  const vehicles = generateVehicles({ count: 400, seed: DEFAULT_SEED });
  assert.equal(vehicles.length, 400);
  assert.equal(new Set(vehicles.map(v => v.id)).size, 400);
  assert.equal(new Set(vehicles.map(v => v.plate)).size, 400);
  assert.equal(new Set(vehicles.map(v => v.vin)).size, 400);
});

test('vehicles are located inside the continental US bounds', () => {
  for (const v of generateVehicles({ count: 200 })) {
    assert.ok(v.lat > 24 && v.lat < 50, `lat ${v.lat}`);
    assert.ok(v.lng > -126 && v.lng < -66, `lng ${v.lng}`);
  }
});

test('seeded random stays in [0, 1)', () => {
  const random = createRandom(7);
  for (let i = 0; i < 1000; i += 1) {
    const n = random();
    assert.ok(n >= 0 && n < 1);
  }
});
