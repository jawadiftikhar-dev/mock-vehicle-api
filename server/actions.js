/**
 * Bounded in-memory log for dispatch actions posted by the dashboard or
 * playground. The mock API intentionally has no database.
 */
export class ActionLog {
  constructor({ limit = 200 } = {}) {
    this.limit = limit;
    this.entries = [];
    this.nextId = 1;
  }

  add(payload) {
    const entry = {
      id: this.nextId++,
      ...payload,
      receivedAt: new Date().toISOString(),
    };
    this.entries.push(entry);
    if (this.entries.length > this.limit) this.entries.shift();
    return entry;
  }

  list() {
    return this.entries.slice().reverse();
  }

  clear() {
    const removed = this.entries.length;
    this.entries = [];
    return removed;
  }
}
