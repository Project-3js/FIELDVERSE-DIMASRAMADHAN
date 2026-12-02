import { BUILDINGS, isProduction, isMachine, isStorage } from '../data/buildings.js';
import { TRUCK_CAPACITY } from '../core/constants.js';
import { key } from '../core/utils.js';

// Transportasi otomatis: truk (lewat jalan) dan konveyor (transfer instan).
export class LogisticsSystem {
  constructor(game) { this.game = game; this.flushCd = 0; }
  get trucks() { return this.game.state.trucks; }

  bufOf(e) { return isProduction(e.type) ? e.outBuf : isMachine(e.type) ? e.buffer : null; }
  bufTotal(e) { return Object.values(this.bufOf(e) || {}).reduce((a, n) => a + n, 0); }

  // Pastikan jumlah truk sesuai jumlah garasi
  syncTrucks() {
    const s = this.game.state;
    const garages = Object.values(s.entities).filter((e) => e.type === 'garage');
    const ids = new Set(garages.map((g) => g.id));
    s.trucks = s.trucks.filter((t) => ids.has(t.garageId));
    for (const gar of garages) {
      const have = s.trucks.filter((t) => t.garageId === gar.id).length;
      for (let i = have; i < BUILDINGS.garage.trucks; i++) {
        s.trucks.push({ id: s.nextId++, garageId: gar.id, x: gar.x + 0.5, z: gar.z + 0.5, state: 'park', path: [], cargo: null, job: null, timer: 0, think: i * 400, workMs: 0, idleMs: 0, msg: 'Parkir' });
      }
    }
  }

  resetTransient() { for (const t of this.trucks) { t.state = 'park'; t.path = []; t.job = null; t.think = 0; } for (const e of Object.values(this.game.state.entities)) e._truck = null; }

  // Transfer buffer → gudang untuk bangunan yang tersambung konveyor
  flushConveyors() {
    const g = this.game;
    for (const e of Object.values(g.state.entities)) {
      const buf = this.bufOf(e);
      if (!buf || !this.bufTotal(e) || !g.grid.isConveyorLinked(e)) continue;
      for (const id of Object.keys(buf)) {
        const added = g.inventory.add(id, buf[id], true);
        buf[id] -= added; if (buf[id] <= 0) delete buf[id];
        if (added) g.events.emit('delivered', { id: e.id, item: id, qty: added, via: 'conveyor' });
      }
    }
  }

  // Mode offline: truk dianggap mengangkut seluruh buffer bangunan yang terhubung jalan
  offlineFlush() {
    const g = this.game;
    if (!this.trucks.length) return;
    for (const e of Object.values(g.state.entities)) {
      const buf = this.bufOf(e);
      if (!buf || !g.grid.isConnected(e)) continue;
      for (const id of Object.keys(buf)) { const a = g.inventory.add(id, buf[id], true); buf[id] -= a; if (buf[id] <= 0) delete buf[id]; }
    }
  }

  update(dt) {
    this.flushCd -= dt;
    if (this.flushCd <= 0) { this.flushCd = 1000; this.flushConveyors(); }
    const g = this.game; const m = g.mods();
    for (const t of this.trucks) {
      const gar = g.state.entities[t.garageId]; if (!gar) continue;
      if (t.state === 'move') { t.workMs += dt; this.step(t, dt, 4 * m.truckSpeed); continue; }
      if (t.state === 'load' || t.state === 'unload') { t.workMs += dt; t.timer -= dt; if (t.timer <= 0) this.finish(t); continue; }
      t.idleMs += dt; t.think -= dt;
      if (t.think <= 0) { t.think = 1500; this.think(t, gar); }
    }
  }

  tile(t) { return [Math.floor(t.x), Math.floor(t.z)]; }

  think(t, gar) {
    const g = this.game; const grid = g.grid;
    let [tx, tz] = this.tile(t);
    // Truk di garasi: berangkat dari jalan di sebelah garasi
    if (!grid.netComp[key(tx, tz)]) {
      const exit = grid.approachTiles(gar, true)[0];
      if (!exit) { t.state = 'park'; t.msg = 'Garasi tidak menempel ke jalan'; t.noRoad = true; return; }
      t.noRoad = false; t.x = exit[0] + 0.5; t.z = exit[1] + 0.5; [tx, tz] = exit;
    }
    if (t.cargo) {
      if (g.inventory.free() <= 0) { t.msg = 'Gudang penuh — menunggu'; t.state = 'wait'; return; }
      const p = grid.nearestStoragePath(tx, tz, true);
      if (!p) { t.msg = 'Tidak ada jalan ke gudang'; t.state = 'wait'; return; }
      t.path = p; t.job = { kind: 'unload' }; t.state = 'move'; t.msg = 'Mengantar ke gudang'; if (!p.length) this.arrive(t);
      return;
    }
    const cands = Object.values(g.state.entities).filter((e) => this.bufOf(e) && this.bufTotal(e) > 0 && !e._truck && !grid.isConveyorLinked(e) && grid.hasRoadAccess(e))
      .sort((a, b) => this.bufTotal(b) - this.bufTotal(a));
    for (const e of cands.slice(0, 4)) {
      const p = grid.pathTo(tx, tz, e, true);
      if (!p) continue;
      e._truck = t.id; t.path = p; t.job = { kind: 'load', id: e.id }; t.state = 'move'; t.msg = `Menjemput dari ${BUILDINGS[e.type].name}`;
      if (!p.length) this.arrive(t);
      return;
    }
    // Tidak ada tugas: kembali parkir dekat garasi
    t.state = 'idle'; t.msg = 'Menunggu muatan';
  }

  step(t, dt, speed) {
    let rem = dt / 1000;
    while (rem > 0 && t.path.length) {
      const n = t.path[0];
      const dx = n.x + 0.5 - t.x, dz = n.z + 0.5 - t.z; const d = Math.hypot(dx, dz);
      if (speed * rem >= d) { t.x = n.x + 0.5; t.z = n.z + 0.5; t.path.shift(); rem -= d / speed; }
      else { t.x += dx / d * speed * rem; t.z += dz / d * speed * rem; rem = 0; }
      if (d > 0.001) t.dir = Math.atan2(dx, dz);
    }
    if (!t.path.length) this.arrive(t);
  }

  arrive(t) {
    t.state = t.job?.kind === 'unload' ? 'unload' : t.job?.kind === 'load' ? 'load' : 'idle';
    t.timer = 1200;
  }

  finish(t) {
    const g = this.game; const m = g.mods();
    if (t.job?.kind === 'load') {
      const e = g.state.entities[t.job.id];
      if (e) {
        e._truck = null;
        const buf = this.bufOf(e); let cap = TRUCK_CAPACITY + m.truckCapBonus;
        t.cargo = t.cargo || {};
        for (const id of Object.keys(buf)) {
          const q = Math.min(cap, buf[id]); if (q <= 0) continue;
          t.cargo[id] = (t.cargo[id] || 0) + q; buf[id] -= q; cap -= q; if (buf[id] <= 0) delete buf[id];
        }
        if (!Object.keys(t.cargo).length) t.cargo = null;
      }
    } else if (t.job?.kind === 'unload' && t.cargo) {
      for (const id of Object.keys(t.cargo)) {
        const a = g.inventory.add(id, t.cargo[id], true); t.cargo[id] -= a;
        if (a) g.events.emit('delivered', { item: id, qty: a, via: 'truck' });
        if (t.cargo[id] <= 0) delete t.cargo[id];
      }
      if (!Object.keys(t.cargo).length) t.cargo = null;
    }
    t.job = null; t.state = 'idle'; t.think = 200;
  }
}
