// Event bus sederhana untuk komunikasi antar-sistem (logika ↔ render ↔ UI)
export class EventBus {
  constructor() { this.map = new Map(); }
  on(evt, fn) {
    if (!this.map.has(evt)) this.map.set(evt, new Set());
    this.map.get(evt).add(fn);
    return () => this.map.get(evt)?.delete(fn);
  }
  emit(evt, payload) {
    const set = this.map.get(evt);
    if (!set) return;
    for (const fn of set) {
      try { fn(payload); } catch (err) { console.error(`[EventBus] handler "${evt}" error:`, err); }
    }
  }
  clear() { this.map.clear(); }
}
