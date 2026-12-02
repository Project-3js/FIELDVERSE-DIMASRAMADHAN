import { BUILDINGS } from '../data/buildings.js';
import { MACHINE_BUFFER_CAP } from '../core/constants.js';
import { footprint } from './GridSystem.js';

// Irigasi (menara air + sprinkler), mesin otomatis (penanam/pemanen), bonus dekorasi.
export class AutomationSystem {
  constructor(game) {
    this.game = game; this.dirty = true;
    this.activeSprinklers = 0; this.decorBonus = 0;
  }

  // Jarak Chebyshev antar-footprint
  dist(a, b) {
    const fa = footprint(a.type, a.rot), fb = footprint(b.type, b.rot);
    const dx = Math.max(0, a.x - (b.x + fb.w - 1), b.x - (a.x + fa.w - 1));
    const dz = Math.max(0, a.z - (b.z + fb.h - 1), b.z - (a.z + fa.h - 1));
    return Math.max(dx, dz);
  }

  recompute() {
    const ents = Object.values(this.game.state.entities);
    const towers = ents.filter((e) => e.type === 'water_tower');
    const sprinklers = ents.filter((e) => e.type === 'sprinkler');
    const fields = ents.filter((e) => e.type === 'field');
    const rS = this.game.mods().sprinklerRadius;
    this.activeSprinklers = 0;
    for (const s of sprinklers) {
      s.inRange = towers.some((t) => this.dist(s, t) <= BUILDINGS.water_tower.radius);
      s.powered = s.inRange && s.enabled !== false;
      if (s.powered) this.activeSprinklers++;
    }
    for (const f of fields) f.irrigated = sprinklers.some((s) => s.powered && this.dist(f, s) <= rS);
    // Bonus dekorasi: dekorasi dalam radius 3 dari rumah pekerja
    const houses = ents.filter((e) => e.type === 'worker_house');
    const decor = ents.filter((e) => BUILDINGS[e.type].decor && houses.some((h) => this.dist(e, h) <= 3));
    this.decorBonus = Math.min(0.1, decor.length * 0.01);
    this.dirty = false;
  }

  fieldsInRange(m) {
    const r = BUILDINGS[m.type].radius;
    return Object.values(this.game.state.entities).filter((f) => f.type === 'field' && this.dist(m, f) <= r);
  }

  bufTotal(m) { return Object.values(m.buffer || {}).reduce((a, n) => a + n, 0); }

  repairCost(m) { return Math.round(BUILDINGS[m.type].cost * 0.15); }
  repair(m) {
    if (m.durability >= 100) return { ok: false, msg: 'Mesin dalam kondisi baik' };
    const c = this.repairCost(m);
    if (!this.game.economy.spend(c, 'maintenance')) return { ok: false, msg: 'Uang tidak cukup untuk perbaikan' };
    m.durability = 100; m.status = 'idle';
    this.game.events.emit('repaired', { id: m.id });
    return { ok: true, cost: c };
  }

  update(dt) {
    if (this.dirty) this.recompute();
    const g = this.game; const wear = g.mods().machineWear;
    for (const m of Object.values(g.state.entities)) {
      if (m.type !== 'auto_planter' && m.type !== 'auto_harvester') continue;
      if (!m.buffer) m.buffer = {};
      m.totalMs = (m.totalMs || 0) + dt;
      if (m.enabled === false) { m.status = 'off'; continue; }
      if (m.durability <= 0) { m.status = 'broken'; continue; }
      if (g.economy.unpaid) { m.status = 'unpaid'; continue; }
      m.cd = (m.cd || 0) - dt;
      if (m.cd > 0) { if (m.status === 'working') m.workMs = (m.workMs || 0) + dt; continue; }
      m.cd = 3000;
      const fields = this.fieldsInRange(m);
      if (!fields.length) { m.status = 'no_fields'; continue; }
      if (m.type === 'auto_planter') {
        const target = fields.find((f) => !f.crop && (f.plannedCrop || m.cropChoice));
        if (!target) { m.status = 'waiting'; continue; }
        const crop = m.cropChoice || target.plannedCrop;
        const r = g.crops.plant(target, crop, 'machine');
        if (!r.ok) { m.status = r.code === 'noseed' ? 'no_seed' : 'waiting'; m.msg = r.msg; continue; }
        m.status = 'working'; m.durability = Math.max(0, m.durability - 0.6 * wear); m.workMs = (m.workMs || 0) + dt;
      } else {
        const target = fields.find((f) => g.crops.isReady(f) && !f._res);
        if (!target) { m.status = 'waiting'; continue; }
        const qty = g.crops.expectedYield(target);
        if (this.bufTotal(m) + qty > MACHINE_BUFFER_CAP) { m.status = 'buffer_full'; continue; }
        const res = g.crops.takeHarvest(target);
        m.buffer[res.item] = (m.buffer[res.item] || 0) + res.qty;
        g.events.emit('harvested', { id: target.id, item: res.item, qty: res.qty, quality: res.quality, source: 'machine' });
        m.status = 'working'; m.durability = Math.max(0, m.durability - 0.8 * wear); m.workMs = (m.workMs || 0) + dt;
      }
      if (m.durability <= 0) g.events.emit('toast', { text: `${BUILDINGS[m.type].name} rusak dan berhenti. Perbaiki lewat panel mesin.`, kind: 'warn' });
    }
  }
}

export const MACHINE_STATUS = {
  working: 'Bekerja', waiting: 'Menunggu lahan', off: 'Dimatikan', broken: 'Rusak — perlu perbaikan',
  no_fields: 'Tidak ada lahan dalam jangkauan', unpaid: 'Berhenti: biaya perawatan belum terbayar', no_seed: 'Bibit habis / uang kurang', buffer_full: 'Buffer penuh — perlu diangkut', idle: 'Siap',
};
