import { REGIONS } from '../data/regions.js';
import { CHUNKS_PER_SIDE } from '../core/constants.js';

export class ExpansionSystem {
  constructor(game) { this.game = game; }
  isOwned(i) { return this.game.state.unlockedChunks.includes(i); }
  adjacentOwned(i) {
    const cx = i % CHUNKS_PER_SIDE, cz = Math.floor(i / CHUNKS_PER_SIDE);
    return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => {
      const nx = cx + dx, nz = cz + dz;
      return nx >= 0 && nz >= 0 && nx < CHUNKS_PER_SIDE && nz < CHUNKS_PER_SIDE && this.isOwned(nz * CHUNKS_PER_SIDE + nx);
    });
  }
  check(i) {
    const r = REGIONS[i]; const g = this.game;
    if (!r) return { ok: false, msg: 'Wilayah tidak ada' };
    if (this.isOwned(i)) return { ok: false, msg: 'Sudah dimiliki' };
    if (!this.adjacentOwned(i)) return { ok: false, msg: 'Harus bersebelahan dengan wilayah milikmu' };
    if (g.state.level < r.level) return { ok: false, msg: `Butuh level ${r.level}` };
    if (r.corner && !g.research.has('land_permit')) return { ok: false, msg: 'Butuh riset Izin Wilayah Lanjutan' };
    if (!g.economy.canAfford(r.cost)) return { ok: false, msg: 'Uang tidak cukup' };
    return { ok: true };
  }
  buy(i) {
    const c = this.check(i); if (!c.ok) return c;
    this.game.economy.spend(REGIONS[i].cost, 'expansion');
    this.game.state.unlockedChunks.push(i);
    this.game.grid.rebuild();
    this.game.progression.addXp(Math.round(REGIONS[i].cost / 50));
    this.game.events.emit('regionBought', { index: i });
    this.game.events.emit('toast', { text: `Wilayah baru: ${REGIONS[i].name}`, kind: 'good' });
    return { ok: true };
  }
}
