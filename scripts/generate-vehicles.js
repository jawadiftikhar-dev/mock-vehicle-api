#!/usr/bin/env node
/**
 * Deterministic vehicle dataset generator.
 *
 * The same seed always produces the same fleet, which keeps tests stable and
 * makes the mock API reproducible between machines.
 *
 * Usage: node scripts/generate-vehicles.js [--count 400] [--seed 1234] [--out data/vehicles.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(here, '..');

export const DEFAULT_COUNT = 400;
export const DEFAULT_SEED = 0x5eed1e;

const FIRST = [
  'James', 'Mary', 'John', 'Patricia', 'Robert', 'Jennifer', 'Michael', 'Linda',
  'William', 'Elizabeth', 'David', 'Barbara', 'Richard', 'Susan', 'Joseph', 'Jessica',
  'Thomas', 'Sarah', 'Charles', 'Karen', 'Christopher', 'Nancy', 'Daniel', 'Lisa',
  'Matthew', 'Betty', 'Anthony', 'Margaret', 'Mark', 'Sandra', 'Donald', 'Ashley',
  'Steven', 'Kimberly', 'Paul', 'Emily', 'Andrew', 'Donna', 'Joshua', 'Michelle',
];

const LAST = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis',
  'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson',
  'Thomas', 'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'Perez', 'Thompson',
  'White', 'Harris', 'Sanchez', 'Clark', 'Ramirez', 'Lewis', 'Robinson', 'Walker',
  'Young', 'Allen', 'King', 'Wright', 'Scott', 'Torres', 'Nguyen', 'Hill', 'Flores',
];

const STATUSES = [
  { value: 'active', weight: 55 },
  { value: 'idle', weight: 25 },
  { value: 'offline', weight: 12 },
  { value: 'maintenance', weight: 8 },
];

const CITIES = [
  { city: 'Seattle', state: 'WA', lat: 47.6062, lng: -122.3321 },
  { city: 'Portland', state: 'OR', lat: 45.5152, lng: -122.6784 },
  { city: 'San Francisco', state: 'CA', lat: 37.7749, lng: -122.4194 },
  { city: 'Los Angeles', state: 'CA', lat: 34.0522, lng: -118.2437 },
  { city: 'San Diego', state: 'CA', lat: 32.7157, lng: -117.1611 },
  { city: 'Phoenix', state: 'AZ', lat: 33.4484, lng: -112.074 },
  { city: 'Las Vegas', state: 'NV', lat: 36.1699, lng: -115.1398 },
  { city: 'Salt Lake City', state: 'UT', lat: 40.7608, lng: -111.891 },
  { city: 'Denver', state: 'CO', lat: 39.7392, lng: -104.9903 },
  { city: 'Albuquerque', state: 'NM', lat: 35.0844, lng: -106.6504 },
  { city: 'Dallas', state: 'TX', lat: 32.7767, lng: -96.797 },
  { city: 'Austin', state: 'TX', lat: 30.2672, lng: -97.7431 },
  { city: 'Houston', state: 'TX', lat: 29.7604, lng: -95.3698 },
  { city: 'Kansas City', state: 'MO', lat: 39.0997, lng: -94.5786 },
  { city: 'Minneapolis', state: 'MN', lat: 44.9778, lng: -93.265 },
  { city: 'Chicago', state: 'IL', lat: 41.8781, lng: -87.6298 },
  { city: 'Detroit', state: 'MI', lat: 42.3314, lng: -83.0458 },
  { city: 'Nashville', state: 'TN', lat: 36.1627, lng: -86.7816 },
  { city: 'Atlanta', state: 'GA', lat: 33.749, lng: -84.388 },
  { city: 'Miami', state: 'FL', lat: 25.7617, lng: -80.1918 },
  { city: 'Charlotte', state: 'NC', lat: 35.2271, lng: -80.8431 },
  { city: 'Washington', state: 'DC', lat: 38.9072, lng: -77.0369 },
  { city: 'Philadelphia', state: 'PA', lat: 39.9526, lng: -75.1652 },
  { city: 'New York', state: 'NY', lat: 40.7128, lng: -74.006 },
  { city: 'Boston', state: 'MA', lat: 42.3601, lng: -71.0589 },
];

const VEHICLES = [
  { type: 'Cargo van', make: 'Ford', model: 'Transit' },
  { type: 'Cargo van', make: 'Mercedes-Benz', model: 'Sprinter' },
  { type: 'Cargo van', make: 'Rivian', model: 'EDV 700' },
  { type: 'Pickup', make: 'Ford', model: 'F-150 Lightning' },
  { type: 'Pickup', make: 'Chevrolet', model: 'Silverado' },
  { type: 'Box truck', make: 'Isuzu', model: 'NPR' },
  { type: 'Box truck', make: 'Freightliner', model: 'M2 106' },
  { type: 'Sedan', make: 'Toyota', model: 'Camry' },
  { type: 'Sedan', make: 'Honda', model: 'Accord' },
  { type: 'SUV', make: 'Jeep', model: 'Grand Cherokee' },
  { type: 'Shuttle', make: 'Ford', model: 'E-450' },
  { type: 'Motorcycle', make: 'Zero', model: 'DSR/X' },
];

const PLATE_LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ'; // no I/O to avoid confusion
const VIN_CHARS = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';

/** Small fast seeded PRNG (mulberry32). */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (random, arr) => arr[Math.floor(random() * arr.length)];
const between = (random, min, max) => random() * (max - min) + min;
const intBetween = (random, min, max) => Math.floor(between(random, min, max + 1));
const round = (n, places = 6) => Number(n.toFixed(places));

function pickStatus(random) {
  const total = STATUSES.reduce((sum, s) => sum + s.weight, 0);
  let roll = random() * total;
  for (const status of STATUSES) {
    roll -= status.weight;
    if (roll <= 0) return status.value;
  }
  return STATUSES[0].value;
}

function makePlate(random, seen) {
  for (;;) {
    const letter = () => PLATE_LETTERS[Math.floor(random() * PLATE_LETTERS.length)];
    const plate = `${letter()}${letter()}-${intBetween(random, 1000, 9999)}-${letter()}${letter()}`;
    if (!seen.has(plate)) {
      seen.add(plate);
      return plate;
    }
  }
}

function makeVin(random, seen) {
  for (;;) {
    let vin = '1MVA';
    while (vin.length < 17) vin += VIN_CHARS[Math.floor(random() * VIN_CHARS.length)];
    if (!seen.has(vin)) {
      seen.add(vin);
      return vin;
    }
  }
}

export function generateVehicles({ count = DEFAULT_COUNT, seed = DEFAULT_SEED } = {}) {
  const random = createRandom(seed);
  const plates = new Set();
  const vins = new Set();
  const drivers = new Set();
  const vehicles = [];

  for (let id = 1; id <= count; id += 1) {
    const home = pick(random, CITIES);
    const spec = pick(random, VEHICLES);
    const status = pickStatus(random);

    let driver = `${pick(random, FIRST)} ${pick(random, LAST)}`;
    let attempt = 0;
    while (drivers.has(driver) && attempt < 50) {
      driver = `${pick(random, FIRST)} ${pick(random, LAST)}`;
      attempt += 1;
    }
    if (drivers.has(driver)) driver = `${driver} ${String.fromCharCode(65 + (id % 26))}.`;
    drivers.add(driver);

    const moving = status === 'active';
    const lat = round(home.lat + between(random, -0.32, 0.32));
    const lng = round(home.lng + between(random, -0.32, 0.32));

    vehicles.push({
      id,
      plate: makePlate(random, plates),
      vin: makeVin(random, vins),
      driver,
      status,
      lat,
      lng,
      city: home.city,
      state: home.state,
      type: spec.type,
      make: spec.make,
      model: spec.model,
      year: intBetween(random, 2018, 2026),
      speed: moving ? intBetween(random, 12, 68) : 0,
      heading: intBetween(random, 0, 359),
      odometer: intBetween(random, 4200, 186000),
      fuel: intBetween(random, moving ? 8 : 22, 100),
      lastSeen: new Date(Date.UTC(2026, 11, 11, 8, 0, 0) - id * 47000).toISOString(),
    });
  }

  return vehicles;
}

function parseArgs(argv) {
  const options = { count: DEFAULT_COUNT, seed: DEFAULT_SEED, out: path.join(ROOT, 'data', 'vehicles.json') };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--count') options.count = Number(argv[++i]) || DEFAULT_COUNT;
    else if (arg === '--seed') options.seed = Number(argv[++i]) || DEFAULT_SEED;
    else if (arg === '--out') options.out = path.resolve(argv[++i] || options.out);
  }
  return options;
}

function isMain() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isMain()) {
  const options = parseArgs(process.argv.slice(2));
  const vehicles = generateVehicles(options);
  fs.mkdirSync(path.dirname(options.out), { recursive: true });
  fs.writeFileSync(options.out, `${JSON.stringify(vehicles, null, 2)}\n`, 'utf8');
  console.log(`Wrote ${vehicles.length} vehicles (seed ${options.seed}) to ${options.out}`);
}
