import fs from 'node:fs';
import path from 'node:path';
import { generateVehicles } from '../scripts/generate-vehicles.js';

export const STATUSES = ['active', 'idle', 'offline', 'maintenance'];
export const SORTABLE_FIELDS = [
  'id', 'plate', 'driver', 'status', 'lat', 'lng', 'speed', 'heading',
  'city', 'state', 'odometer', 'fuel', 'lastSeen',
];
const MUTABLE_FIELDS = new Set(['status', 'speed', 'heading', 'lat', 'lng', 'fuel', 'odometer', 'driver']);

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const round = (n, places = 6) => Number(n.toFixed(places));

function asPositiveInt(value, fallback) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

function normalizeText(value) {
  return String(value ?? '').trim().toLowerCase();
}

/**
 * In-memory vehicle store backed by a JSON file.
 *
 * The whole dataset lives in memory; writes are debounced and committed
 * atomically (write to a temp file, then rename) so a crash can never leave a
 * half-written dataset behind.
 */
export class VehicleStore {
  constructor(file, { flushDelayMs = 10000 } = {}) {
    this.file = file;
    this.flushDelayMs = flushDelayMs;
    this.vehicles = [];
    this.byId = new Map();
    this.updatedAt = null;
    this.dirty = false;
    this.flushTimer = null;
  }

  init() {
    if (fs.existsSync(this.file)) {
      const raw = fs.readFileSync(this.file, 'utf8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error(`Dataset at ${this.file} must be a non-empty array`);
      }
      this.#setAll(parsed);
    } else {
      this.#setAll(generateVehicles());
      this.dirty = true;
      this.flushNow();
    }
    return this;
  }

  #setAll(vehicles) {
    this.vehicles = vehicles;
    this.byId = new Map(vehicles.map(v => [v.id, v]));
  }

  get size() {
    return this.vehicles.length;
  }

  all() {
    return this.vehicles;
  }

  get(id) {
    return this.byId.get(Number(id)) || null;
  }

  /** Filter, sort and paginate in one pass. */
  list({ status, q, sort = 'id', order = 'asc', page = 1, limit = 25 } = {}) {
    const statusFilter = STATUSES.includes(status) ? status : null;
    const needle = normalizeText(q);
    const sortKey = SORTABLE_FIELDS.includes(sort) ? sort : 'id';
    const direction = order === 'desc' ? -1 : 1;

    let rows = this.vehicles;
    if (statusFilter) rows = rows.filter(v => v.status === statusFilter);
    if (needle) {
      rows = rows.filter(v =>
        String(v.id) === needle ||
        [v.plate, v.driver, v.status, v.city, v.state, v.vin, v.type, v.make, v.model]
          .some(value => normalizeText(value).includes(needle)));
    }

    rows = rows.slice().sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      let cmp;
      if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv;
      else cmp = String(av).localeCompare(String(bv), undefined, { sensitivity: 'base' });
      if (cmp !== 0) return cmp * direction;
      return a.id - b.id;
    });

    const total = rows.length;
    const perPage = clamp(asPositiveInt(limit, 25), 1, this.vehicles.length);
    const pages = Math.max(1, Math.ceil(total / perPage));
    const currentPage = clamp(asPositiveInt(page, 1), 1, pages);
    const start = (currentPage - 1) * perPage;

    return {
      data: rows.slice(start, start + perPage),
      meta: {
        total,
        dataset: this.vehicles.length,
        page: currentPage,
        limit: perPage,
        pages,
        sort: sortKey,
        order: direction === -1 ? 'desc' : 'asc',
        status: statusFilter,
        q: q ? String(q) : null,
      },
    };
  }

  stats() {
    const counts = Object.fromEntries(STATUSES.map(s => [s, 0]));
    let speedSum = 0;
    let moving = 0;
    const cities = new Set();
    const states = new Set();
    let miles = 0;

    for (const v of this.vehicles) {
      counts[v.status] = (counts[v.status] || 0) + 1;
      if (v.speed > 0) { speedSum += v.speed; moving += 1; }
      if (v.city) cities.add(v.city);
      if (v.state) states.add(v.state);
      miles += v.odometer || 0;
    }

    return {
      total: this.vehicles.length,
      byStatus: counts,
      avgSpeed: moving ? round(speedSum / moving, 1) : 0,
      moving,
      cities: cities.size,
      states: states.size,
      totalMiles: miles,
      updatedAt: this.updatedAt,
    };
  }

  update(id, patch) {
    const vehicle = this.get(id);
    if (!vehicle) return null;
    const next = { ...vehicle };
    const ranges = { speed: [0, 120], heading: [0, 359], fuel: [0, 100], odometer: [0, 10000000] };
    let changed = 0;

    for (const [key, value] of Object.entries(patch || {})) {
      if (!MUTABLE_FIELDS.has(key)) continue;

      if (key === 'status') {
        if (!STATUSES.includes(value)) continue;
        next.status = value;
        changed += 1;
      } else if (key === 'driver') {
        const driver = String(value).trim().slice(0, 80);
        if (!driver) continue;
        next.driver = driver;
        changed += 1;
      } else if (key === 'lat' || key === 'lng') {
        const n = Number(value);
        if (!Number.isFinite(n)) continue;
        const bound = key === 'lat' ? 90 : 180;
        next[key] = Math.round(Math.min(bound, Math.max(-bound, n)) * 1e6) / 1e6;
        changed += 1;
      } else {
        const n = Number(value);
        if (!Number.isFinite(n)) continue;
        const [min, max] = ranges[key];
        next[key] = Math.round(Math.min(max, Math.max(min, n)));
        changed += 1;
      }
    }

    if (changed === 0) return null;
    next.lastSeen = new Date().toISOString();
    const index = this.vehicles.indexOf(vehicle);
    this.vehicles[index] = next;
    this.byId.set(next.id, next);
    this.touch();
    return next;
  }

  /** Move one random vehicle a little, as if it were reporting live. */
  tick(random = Math.random) {
    if (this.vehicles.length === 0) return null;
    const active = this.vehicles.filter(v => v.status === 'active');
    const pool = active.length > 0 ? active : this.vehicles;
    const vehicle = pool[Math.floor(random() * pool.length)];

    const jitter = (value, delta, min, max) => round(clamp(value + (random() * 2 - 1) * delta, min, max));
    const next = {
      ...vehicle,
      lat: jitter(vehicle.lat, 0.012, 24.4, 49.1),
      lng: jitter(vehicle.lng, 0.012, -125.0, -66.0),
      speed: vehicle.status === 'active' ? clamp(Math.round(vehicle.speed + (random() * 16 - 8)), 5, 82) : 0,
      heading: Math.round((vehicle.heading + (random() * 44 - 22) + 360) % 360),
      fuel: Math.max(0, vehicle.fuel - (random() < 0.08 ? 1 : 0)),
      lastSeen: new Date().toISOString(),
    };

    const index = this.vehicles.indexOf(vehicle);
    this.vehicles[index] = next;
    this.byId.set(next.id, next);
    this.touch();
    return next;
  }

  touch() {
    this.dirty = true;
    this.updatedAt = new Date().toISOString();
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushNow();
    }, this.flushDelayMs);
    if (typeof this.flushTimer.unref === 'function') this.flushTimer.unref();
  }

  flushNow() {
    if (!this.dirty) return false;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, `${JSON.stringify(this.vehicles, null, 2)}\n`, 'utf8');
    fs.renameSync(tmp, this.file);
    this.dirty = false;
    return true;
  }

  close() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.flushNow();
  }
}
