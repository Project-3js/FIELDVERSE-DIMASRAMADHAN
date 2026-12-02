import { BUILDINGS, isProduction } from '../data/buildings.js';
import { FACTORY_BUFFER_CAP } from '../core/constants.js';
import { ITEMS } from '../data/items.js';
import { REGIONS } from '../data/regions.js';
import { chunkIndexOf } from '../core/utils.js';

export const FACTORY_STATUS = {
  running: 'Berproduksi',
  paused: 'Dihentikan pemain',
  no_operator: 'Menunggu operator',
  no_input: 'Bahan baku habis',
  output_full: 'Buffer hasil penuh',
  not_connected: 'Tidak terhubung ke gudang',
  no_money: 'Saldo tidak cukup untuk biaya produksi',
  unpaid: 'Berhenti: biaya perawatan belum terbayar',
  idle: 'Siap',
};

// Pabrik: tarik bahan dari gudang (lewat jalan/konveyor) → proses → hasil ke buffer pabrik.
// Hasil diangkut ke gudang oleh truk, pekerja angkut, atau langsung bila tersambung konveyor.
export class ProductionSystem {
  constructor(game) { this.game = game; }

  bufTotal(e) { return Object.values(e.outBuf || {}).reduce((a, n) => a + n, 0); }

  init(e) {
    if (e.outBuf === undefined) e.outBuf = {};
    if (e.active === undefined) e.active = true;
    if (e.progress === undefined) e.progress = 0;
    if (e.cycle === undefined) e.cycle = 0;
    if (e.running === undefined) e.running = false;
    if (e.runMs === undefined) { e.runMs = 0; e.totalMs = 0; }
  }

  speed(e, offline = false) {
    const g = this.game;
    const w = !offline && e.operatorId ? g.workers.get(e.operatorId) : null;
    const zone = 1 + (REGIONS[chunkIndexOf(e.x, e.z)]?.industry || 0); // bonus kawasan industri
    if (w && w.state === 'operate') return g.workers.efficiency(w) * zone;
    if (g.mods().autoProduction) return 0.75 * zone;
    return 0;
  }

  // Waktu angkut bahan dari gudang: makin jauh jalurnya makin lama
  fetchMs(e) {
    if (this.game.grid.isConveyorLinked(e)) return 0;
    const t = this.game.grid.approachTiles(e, true)[0];
    if (!t) return 4000;
    const p = this.game.grid.nearestStoragePath(t[0], t[1], true);
    return p ? p.length * 250 : 4000;
  }

  update(dt, offline = false) {
    const g = this.game;
    for (const e of Object.values(g.state.entities)) {
      if (!isProduction(e.type)) continue;
      this.init(e);
      const r = BUILDINGS[e.type].recipe;
      e.totalMs += dt;
      if (e.active === false) { e.status = 'paused'; continue; }
      if (g.economy.unpaid) { e.status = 'unpaid'; continue; }
      const spd = this.speed(e, offline);
      if (!e.running) {
        if (spd <= 0) { e.status = 'no_operator'; continue; }
        const outQty = Object.values(r.out).reduce((a, n) => a + n, 0);
        if (this.bufTotal(e) + outQty > FACTORY_BUFFER_CAP) { e.status = 'output_full'; continue; }
        if (!g.grid.isConnected(e)) { e.status = 'not_connected'; continue; }
        if (!g.inventory.hasAll(r.in)) { e.status = 'no_input'; e.missing = Object.keys(r.in).filter((id) => !g.inventory.has(id, r.in[id])); continue; }
        if (!g.economy.canAfford(r.cost)) { e.status = 'no_money'; continue; }
        g.inventory.removeAll(r.in);
        g.economy.spend(r.cost, 'production');
        e.running = true; e.progress = 0;
        e.cycle = r.time * 1000 + (offline ? 0 : this.fetchMs(e));
      }
      if (spd <= 0) { e.status = 'no_operator'; continue; }
      e.status = 'running'; e.runMs += dt;
      e.progress += dt * spd;
      if (e.progress >= e.cycle) {
        e.running = false; e.progress = 0;
        for (const [id, n] of Object.entries(r.out)) e.outBuf[id] = (e.outBuf[id] || 0) + n;
        const n = Object.values(r.out).reduce((a, b) => a + b, 0);
        const isProduct = Object.keys(r.out).some((id) => ITEMS[id].category === 'product');
        if (isProduct) g.state.stats.produced += n;
        const made = g.state.stats.made || (g.state.stats.made = {});
        for (const [id, q] of Object.entries(r.out)) made[id] = (made[id] || 0) + q;
        g.progression.addXp(Math.max(2, Math.round(r.time / 6)));
        g.events.emit('produced', { id: e.id, out: r.out });
      }
    }
  }
}
