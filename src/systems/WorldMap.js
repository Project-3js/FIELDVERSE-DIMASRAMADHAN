import { GRID, WORLD_W, WORLD_H, TOWN_X0, VILLAGE_ROAD_Z } from '../core/constants.js';
import { Heap } from './GridSystem.js';
import { T, buildTownTiles, ZONES, STALLS, TOWN_BUILDINGS } from '../data/town.js';
import { isNetwork } from '../data/buildings.js';
import { REGIONS } from '../data/regions.js';
import { chunkIndexOf } from '../core/utils.js';

const wkey = (x, z) => z * WORLD_W + x;
export const inWorld = (x, z) => x >= 0 && z >= 0 && x < WORLD_W && z < WORLD_H;
export const isTown = (x) => x >= TOWN_X0;

// Peta dunia terpadu: pertanian (grid dinamis) + desa (tile statis).
// Menyediakan biaya jalan & pathfinding A* lintas area untuk Manajer, NPC, dan kendaraan.
// mode: 'walk' | 'vehicle' (truk/pickup: jalan diutamakan, tidak boleh masuk lahan/taman) | 'tractor' (boleh di lahan)
export class WorldMap {
  constructor(game) { this.game = game; this.town = buildTownTiles(); }

  townTile(x, z) { return this.town[wkey(x, z)]; }

  cost(x, z, mode = 'walk') {
    if (!inWorld(x, z)) return Infinity;
    if (!isTown(x)) {
      const g = this.game.grid;
      if (mode === 'walk') return g.stepCost(x, z, false);
      const base = g.stepCost(x, z, false);
      if (base === Infinity) return Infinity;
      const e = g.entityAt(x, z);
      if (!e) return mode === 'tractor' ? 2 : 3;
      if (isNetwork(e.type)) return e.type === 'conveyor' && mode !== 'tractor' ? 4 : 1;
      if (e.type === 'field') return mode === 'tractor' ? 1.5 : Infinity;
      return Infinity;
    }
    const t = this.townTile(x, z);
    if (t === T.BLOCK) return Infinity;
    if (mode === 'walk') return t === T.ROAD || t === T.PATH ? 1 : t === T.PARK ? 1.4 : 2;
    if (t === T.ROAD) return 1;
    if (t === T.PATH) return 2;
    if (t === T.PARK) return Infinity;
    return 4;
  }

  canStand(px, pz, mode = 'walk') { return this.cost(Math.floor(px), Math.floor(pz), mode) < Infinity; }

  // Tile terdekat yang bisa dipijak dari (x,z) dalam radius r
  nearestStandable(x, z, mode = 'walk', r = 6) {
    if (this.cost(x, z, mode) < Infinity) return [x, z];
    for (let d = 1; d <= r; d++) for (let dz = -d; dz <= d; dz++) for (let dx = -d; dx <= d; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
      if (this.cost(x + dx, z + dz, mode) < Infinity) return [x + dx, z + dz];
    }
    return null;
  }

  // A* lintas dunia. goals: [[x,z],...]. Mengembalikan [{x,z}] tanpa titik awal, atau null.
  findPath(sx, sz, goals, mode = 'walk', maxNodes = 9000) {
    goals = goals.filter(([x, z]) => inWorld(x, z));
    if (!goals.length) return null;
    const goalSet = new Set(goals.map(([x, z]) => wkey(x, z)));
    const start = wkey(sx, sz);
    if (goalSet.has(start)) return [];
    const h = (k) => { const x = k % WORLD_W, z = (k / WORLD_W) | 0; let m = Infinity; for (const [gx, gz] of goals) { const d = Math.abs(gx - x) + Math.abs(gz - z); if (d < m) m = d; } return m; };
    const g = new Map([[start, 0]]); const came = new Map();
    const open = new Heap(); open.push(start, h(start));
    let n = 0;
    while (open.size && n++ < maxNodes) {
      const cur = open.pop();
      if (goalSet.has(cur)) {
        const path = []; let c = cur;
        while (c !== start) { path.push({ x: c % WORLD_W, z: (c / WORLD_W) | 0 }); c = came.get(c); }
        return path.reverse();
      }
      const cx = cur % WORLD_W, cz = (cur / WORLD_W) | 0;
      for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
        if (!inWorld(nx, nz)) continue;
        const nk = wkey(nx, nz);
        const cost = this.cost(nx, nz, mode);
        if (cost === Infinity) continue;
        const ng = g.get(cur) + cost;
        if (ng < (g.get(nk) ?? Infinity)) { g.set(nk, ng); came.set(nk, cur); open.push(nk, ng + h(nk)); }
      }
    }
    return null;
  }

  // Jalur dari titik float ke titik float tujuan (tile terdekat yang bisa dipijak)
  route(fx, fz, tx, tz, mode = 'walk') {
    const s = this.nearestStandable(Math.floor(fx), Math.floor(fz), mode, 3);
    const t = this.nearestStandable(Math.floor(tx), Math.floor(tz), mode, 6);
    if (!s || !t) return null;
    return this.findPath(s[0], s[1], [t], mode);
  }

  // Nama lokasi untuk HUD & mini-map
  locationName(px, pz) {
    const x = Math.floor(px), z = Math.floor(pz);
    if (!isTown(x)) {
      if (z === VILLAGE_ROAD_Z && x > 21) return 'Jalan Desa';
      const i = chunkIndexOf(Math.max(0, Math.min(GRID - 1, x)), Math.max(0, Math.min(GRID - 1, z)));
      return `Pertanian · ${REGIONS[i].name}`;
    }
    for (const zn of ZONES) { const r = zn.rect; if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return zn.name; }
    return 'Desa Fieldverse';
  }

  stall(id) { return STALLS.find((s) => s.id === id); }
  building(id) { return TOWN_BUILDINGS.find((b) => b.id === id); }
}
