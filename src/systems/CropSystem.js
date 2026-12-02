import { CROPS } from '../data/crops.js';
import { REGIONS } from '../data/regions.js';
import { QUALITY_MULT, WATER_BONUS } from '../core/constants.js';
import { chunkIndexOf } from '../core/utils.js';

// Pertumbuhan tanaman. Pertumbuhan disimpan sebagai progres (ms) sehingga tetap akurat
// saat kecepatan game diubah dan saat progres offline dihitung dari timestamp save.
export class CropSystem {
  constructor(game) { this.game = game; }

  isUnlocked(cropId) {
    const c = CROPS[cropId];
    return !!c && (!c.unlock || this.game.research.has(c.unlock));
  }

  growthRate(f) {
    const crop = CROPS[f.crop]; if (!crop) return 0;
    let r = 1;
    const region = REGIONS[chunkIndexOf(f.x, f.z)];
    if (region?.bonus?.[f.crop]) r *= region.bonus[f.crop];
    const watered = !this.game.offline && f.wateredUntil > this.game.state.simTime;
    if (f.irrigated) r *= 1 + this.game.mods().irrigationBonus;
    else if (watered) r *= 1 + WATER_BONUS; // disiram manual oleh manajer/pekerja
    else if (crop.needsWater) r *= 0.5;
    return r;
  }

  stage(f) {
    if (!f.crop) return -1;
    const p = f.growth / f.growTotal;
    if (p >= 1) return 3;
    if (p >= 0.5) return 2;
    if (p >= 0.15) return 1;
    return 0;
  }
  isReady(f) { return !!f.crop && f.growth >= f.growTotal; }
  remaining(f) { const r = this.growthRate(f) || 1; return Math.max(0, (f.growTotal - f.growth) / r); }

  quality(f) {
    let q = 1;
    if (f.fertilized) q++;
    if (f.growTotal > 0 && f.wetMs / f.growTotal >= 0.5) q++;
    return q;
  }

  expectedYield(f, cropId = f.crop, fertilized = f.fertilized) {
    const crop = CROPS[cropId];
    const q = f.crop ? this.quality(f) : 1 + (fertilized ? 1 : 0) + (f.irrigated ? 1 : 0);
    let y = crop.yield * this.game.mods().yieldMult * QUALITY_MULT[q];
    if (crop.needsFertilizer && !fertilized) y *= 0.6;
    return Math.max(1, Math.round(y));
  }

  update(dt) {
    for (const f of Object.values(this.game.state.entities)) {
      if (f.type !== 'field' || !f.crop || f.growth >= f.growTotal) continue;
      f.growth += dt * this.growthRate(f);
      if (f.irrigated || (!this.game.offline && f.wateredUntil > this.game.state.simTime)) f.wetMs += dt;
      if (f.growth >= f.growTotal) { f.growth = f.growTotal; this.game.events.emit('cropReady', { id: f.id }); }
    }
  }

  // Menanam. source: player | worker | machine. Bibit diambil dari lumbung atau dibeli otomatis.
  plant(f, cropId, source = 'player') {
    if (!f || f.type !== 'field') return { ok: false, msg: 'Bukan lahan tanam' };
    if (f.crop) return { ok: false, msg: 'Lahan masih berisi tanaman' };
    if (!this.isUnlocked(cropId)) return { ok: false, msg: 'Tanaman belum dibuka (riset)' };
    const crop = CROPS[cropId];
    const s = this.game.state;
    if ((s.seeds[cropId] || 0) <= 0) {
      if (!s.policy.autoBuySeeds) return { ok: false, msg: `Bibit ${crop.name} habis`, code: 'noseed' };
      if (!this.game.economy.spend(crop.seedPrice, 'seeds')) return { ok: false, msg: `Uang tidak cukup untuk bibit ${crop.name}`, code: 'noseed' };
    } else s.seeds[cropId]--;
    let fert = false;
    if ((s.policy.useFertilizer || crop.needsFertilizer) && this.game.inventory.count('fertilizer') > 0) {
      this.game.inventory.remove('fertilizer', 1); fert = true;
    }
    Object.assign(f, { crop: cropId, growth: 0, growTotal: crop.growMin * 60000, wetMs: 0, fertilized: fert, plannedCrop: cropId, wateredUntil: 0 });
    s.stats.planted++;
    this.game.events.emit('planted', { id: f.id, crop: cropId, source });
    return { ok: true };
  }

  // Mengambil hasil panen dari lahan (tanpa memasukkan ke gudang). Pemanggil menentukan tujuan.
  takeHarvest(f) {
    if (!this.isReady(f)) return null;
    const res = { item: f.crop, qty: this.expectedYield(f), quality: this.quality(f) };
    const xp = CROPS[f.crop].xp;
    Object.assign(f, { crop: null, growth: 0, growTotal: 0, wetMs: 0, fertilized: false });
    this.game.state.stats.harvested += res.qty;
    this.game.progression.addXp(xp);
    return res;
  }
}
