/* Thin wrapper around EventSource with pause/resume and connection state.
   On GitHub Pages it falls back to a simulated stream over the bundled data. */
import { STATIC_DEMO } from './api-client.js';
import { loadDemoData } from './demo-api.js';

function createDemoStream({ onPosition, onStatus, onConnection }) {
  let paused = false;
  let closed = false;
  let sequence = 0;
  onConnection?.('live');

  const emit = async () => {
    if (closed || paused) return;
    try {
      const vehicles = await loadDemoData();
      if (vehicles.length === 0) return;
      const base = vehicles[Math.floor(Math.random() * vehicles.length)];
      sequence += 1;
      onPosition?.({
        ...base,
        lat: Number((base.lat + (Math.random() - 0.5) * 0.02).toFixed(6)),
        lng: Number((base.lng + (Math.random() - 0.5) * 0.02).toFixed(6)),
        speed: base.status === 'active' ? base.speed : 0,
        timestamp: new Date().toISOString(),
        sequence,
      });
    } catch { /* dataset unavailable - nothing to emit */ }
  };

  const first = setTimeout(emit, 1200);
  const timer = setInterval(emit, 5000);
  return {
    pause() { paused = true; },
    resume() { paused = false; },
    get paused() { return paused; },
    get readyState() { return closed ? 2 : 1; },
    close() {
      closed = true;
      clearTimeout(first);
      clearInterval(timer);
      onConnection?.('closed');
    },
  };
}

export function createFleetStream(options = {}) {
  if (STATIC_DEMO) return createDemoStream(options);

  const { onPosition, onStatus, onConnection } = options;
  let source = null;
  let paused = false;
  let closed = false;

  const connection = state => {
    if (typeof onConnection === 'function') onConnection(state);
  };

  const connect = () => {
    if (closed) return;
    source = new EventSource('/api/positions');
    source.addEventListener('open', () => connection('live'));
    source.addEventListener('error', () => {
      connection(source && source.readyState === EventSource.CLOSED ? 'offline' : 'reconnecting');
    });
    source.addEventListener('position', event => {
      if (paused) return;
      try {
        const data = JSON.parse(event.data);
        if (typeof onPosition === 'function') onPosition(data, event);
      } catch { /* malformed event - ignore */ }
    });
    source.addEventListener('status', event => {
      if (paused) return;
      try {
        const data = JSON.parse(event.data);
        if (typeof onStatus === 'function') onStatus(data, event);
      } catch { /* malformed event - ignore */ }
    });
  };

  connect();

  return {
    pause() { paused = true; },
    resume() { paused = false; },
    get paused() { return paused; },
    get readyState() { return source ? source.readyState : EventSource.CLOSED; },
    close() {
      closed = true;
      if (source) source.close();
      connection('closed');
    },
  };
}
