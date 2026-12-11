import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.join(here, '..');

function readVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    return pkg.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function positiveInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export function loadConfig(overrides = {}) {
  return {
    port: positiveInt(process.env.PORT, 3000),
    host: process.env.HOST || '0.0.0.0',
    publicDir: path.join(ROOT, 'public'),
    dataFile: process.env.DATA_FILE || path.join(ROOT, 'data', 'vehicles.json'),
    sseIntervalMs: positiveInt(process.env.SSE_INTERVAL_MS, 5000),
    heartbeatMs: positiveInt(process.env.SSE_HEARTBEAT_MS, 15000),
    version: readVersion(),
    siteUrl: (process.env.SITE_URL || 'https://mock-vehicle-api.netlify.app').replace(/\/$/, ''),
    ...overrides,
  };
}
