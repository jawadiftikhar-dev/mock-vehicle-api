#!/usr/bin/env node
/**
 * Fleet Live / Mock Vehicle API platform entry point.
 * Zero runtime dependencies: only the Node standard library.
 */
import { loadConfig, ROOT } from './server/config.js';
import { VehicleStore } from './server/data.js';
import { SseHub, startFleetTicker } from './server/sse.js';
import { ActionLog } from './server/actions.js';
import { createApp } from './server/app.js';

const config = loadConfig();
const store = new VehicleStore(config.dataFile).init();
const hub = new SseHub({ heartbeatMs: config.heartbeatMs });
const actions = new ActionLog();
const stopTicker = startFleetTicker({ store, hub, intervalMs: config.sseIntervalMs });

const app = createApp({ config, store, hub, actions, root: ROOT });

app.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${config.port} is already in use. Set PORT to a free port and try again.`);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});

app.listen(config.port, config.host, () => {
  const shownHost = config.host === '0.0.0.0' ? 'localhost' : config.host;
  console.log(`\n  Fleet Live - Mock Vehicle API`);
  console.log(`  ${store.size} vehicles | SSE every ${config.sseIntervalMs}ms | zero dependencies\n`);
  console.log(`  Site        http://${shownHost}:${config.port}/`);
  console.log(`  Dashboard   http://${shownHost}:${config.port}/dashboard`);
  console.log(`  API         http://${shownHost}:${config.port}/api`);
  console.log(`  Stream      http://${shownHost}:${config.port}/api/positions`);
  console.log(`  Health      http://${shownHost}:${config.port}/api/health\n`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n${signal} received - shutting down...`);
  stopTicker();
  hub.closeAll();
  store.close();
  app.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('exit', () => store.close());
