/**
 * Server-Sent Events hub: one place that owns client sockets, heartbeats and
 * broadcasting. Every event is written as a spec-compliant SSE frame.
 */
export class SseHub {
  constructor({ heartbeatMs = 15000 } = {}) {
    this.clients = new Set();
    this.heartbeatMs = heartbeatMs;
    this.eventsSent = 0;
    this.startedAt = Date.now();
    this.heartbeat = null;
  }

  get size() {
    return this.clients.size;
  }

  add(req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });
    res.write('retry: 3000\n');
    res.write(': connected\n\n');

    const client = { res, since: Date.now(), sent: 0 };
    this.clients.add(client);
    this.#ensureHeartbeat();

    const cleanup = () => {
      this.clients.delete(client);
      if (this.clients.size === 0) this.#stopHeartbeat();
    };
    req.on('close', cleanup);
    req.on('error', cleanup);
    res.on('error', cleanup);
    return client;
  }

  send(client, event, data, id) {
    const payload = typeof data === 'string' ? data : JSON.stringify(data);
    let frame = '';
    if (id != null) frame += `id: ${id}\n`;
    if (event) frame += `event: ${event}\n`;
    for (const line of payload.split('\n')) frame += `data: ${line}\n`;
    frame += '\n';
    try {
      client.res.write(frame);
      client.sent += 1;
      this.eventsSent += 1;
      return true;
    } catch {
      this.clients.delete(client);
      return false;
    }
  }

  broadcast(event, data, id) {
    for (const client of this.clients) this.send(client, event, data, id);
    return this.clients.size;
  }

  #ensureHeartbeat() {
    if (this.heartbeat || this.heartbeatMs <= 0) return;
    this.heartbeat = setInterval(() => {
      for (const client of this.clients) {
        try {
          client.res.write(': ping\n\n');
        } catch {
          this.clients.delete(client);
        }
      }
    }, this.heartbeatMs);
    if (typeof this.heartbeat.unref === 'function') this.heartbeat.unref();
  }

  #stopHeartbeat() {
    if (!this.heartbeat) return;
    clearInterval(this.heartbeat);
    this.heartbeat = null;
  }

  closeAll() {
    this.#stopHeartbeat();
    for (const client of this.clients) {
      try { client.res.end(); } catch { /* already closed */ }
    }
    this.clients.clear();
  }
}

/**
 * Drives the simulated fleet: every tick moves one vehicle and broadcasts the
 * new position. Also emits a `status` event when a vehicle changes status.
 */
export function startFleetTicker({ store, hub, intervalMs = 5000 }) {
  let sequence = 0;
  let ticks = 0;
  const timer = setInterval(() => {
    const vehicle = store.tick();
    if (!vehicle) return;
    ticks += 1;
    sequence += 1;
    hub.broadcast('position', {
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
      sequence,
    }, sequence);

    // Every 20 ticks, flip one vehicle's status so the fleet feels alive.
    if (ticks % 20 === 0) {
      const target = store.all()[Math.floor(Math.random() * store.size)];
      if (target) {
        const order = ['active', 'idle', 'maintenance', 'offline'];
        const next = order[(order.indexOf(target.status) + 1) % order.length];
        const updated = store.update(target.id, { status: next });
        if (updated) {
          sequence += 1;
          hub.broadcast('status', {
            id: updated.id,
            plate: updated.plate,
            status: updated.status,
            timestamp: updated.lastSeen,
            sequence,
          }, sequence);
        }
      }
    }
  }, intervalMs);

  return () => clearInterval(timer);
}
