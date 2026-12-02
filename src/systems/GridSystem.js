import { GRID } from '../core/constants.js';
import { key, inBounds, chunkIndexOf } from '../core/utils.js';
import { BUILDINGS, isNetwork, isStorage, isWalkable } from '../data/buildings.js';

// Biner heap kecil untuk A*
export class Heap {
  constructor() { this.a = []; }
  push(n, p) { const a = this.a; a.push([p, n]); let i = a.length - 1; while (i > 0) { const j = (i - 1) >> 1; if (a[j][0] <= a[i][0]) break; [a[i], a[j]] = [a[j], a[i]]; i = j; } }
  pop() { const a = this.a; const top = a[0]; const last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } } return top[1]; }
  get size() { return this.a.length; }
}

export function footprint(type, rot = 0) {
  const d = BUILDINGS[type];
  return rot % 2 ? { w: d.h, h: d.w } : { w: d.w, h: d.h };
}

// Sistem grid: okupansi tile, validasi penempatan, jaringan jalan, dan pathfinding.
export class GridSystem {
  constructor(game) {
    this.game = game;
    this.occ = new Int32Array(GRID * GRID);
    this.netComp = new Int32Array(GRID * GRID);   // komponen jalan+konveyor
    this.convComp = new Int32Array(GRID * GRID);  // komponen konveyor saja
    this.storageComps = new Set();
    this.convStorageComps = new Set();
    this.version = 0;
  }

  tilesFor(type, x, z, rot = 0) {
    const { w, h } = footprint(type, rot);
    const out = [];
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) out.push([x + dx, z + dz]);
    return out;
  }

  isUnlocked(x, z) { return inBounds(x, z) && this.game.state.unlockedChunks.includes(chunkIndexOf(x, z)); }
  entityAt(x, z) { if (!inBounds(x, z)) return null; const id = this.occ[key(x, z)]; return id ? this.game.state.entities[id] : null; }

  rebuild() {
    this.occ.fill(0);
    for (const e of Object.values(this.game.state.entities)) {
      for (const [x, z] of this.tilesFor(e.type, e.x, e.z, e.rot)) if (inBounds(x, z)) this.occ[key(x, z)] = e.id;
    }
    this.computeNetworks();
    this.version++;
  }

  canPlace(type, x, z, rot = 0, ignoreId = 0) {
    if (!BUILDINGS[type]) return { ok: false, reason: 'Objek tidak dikenal' };
    for (const [tx, tz] of this.tilesFor(type, x, z, rot)) {
      if (!inBounds(tx, tz)) return { ok: false, reason: 'Di luar peta' };
      if (!this.isUnlocked(tx, tz)) return { ok: false, reason: 'Wilayah belum dibeli' };
      const o = this.occ[key(tx, tz)];
      if (o && o !== ignoreId) return { ok: false, reason: 'Tempat sudah terisi' };
    }
    return { ok: true };
  }

  // Tile di sekeliling footprint (tanpa diagonal)
  perimeter(e) {
    const { w, h } = footprint(e.type, e.rot);
    const out = [];
    for (let dx = 0; dx < w; dx++) { out.push([e.x + dx, e.z - 1]); out.push([e.x + dx, e.z + h]); }
    for (let dz = 0; dz < h; dz++) { out.push([e.x - 1, e.z + dz]); out.push([e.x + w, e.z + dz]); }
    return out.filter(([x, z]) => inBounds(x, z));
  }

  computeNetworks() {
    const ents = this.game.state.entities;
    this.netComp.fill(0); this.convComp.fill(0);
    const flood = (arr, test) => {
      let comp = 0;
      for (let i = 0; i < GRID * GRID; i++) {
        if (arr[i] || !test(i)) continue;
        comp++;
        const stack = [i]; arr[i] = comp;
        while (stack.length) {
          const c = stack.pop(); const cx = c % GRID, cz = (c / GRID) | 0;
          for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
            if (!inBounds(nx, nz)) continue; const k = key(nx, nz);
            if (!arr[k] && test(k)) { arr[k] = comp; stack.push(k); }
          }
        }
      }
    };
    const typeAt = (k) => { const id = this.occ[k]; return id ? ents[id]?.type : null; };
    flood(this.netComp, (k) => isNetwork(typeAt(k)));
    flood(this.convComp, (k) => typeAt(k) === 'conveyor');
    this.storageComps.clear(); this.convStorageComps.clear();
    for (const e of Object.values(ents)) {
      if (!isStorage(e.type)) continue;
      for (const [x, z] of this.perimeter(e)) {
        const k = key(x, z);
        if (this.netComp[k]) this.storageComps.add(this.netComp[k]);
        if (this.convComp[k]) this.convStorageComps.add(this.convComp[k]);
      }
    }
  }

  netCompsOf(e) {
    const s = new Set();
    for (const [x, z] of this.perimeter(e)) { const c = this.netComp[key(x, z)]; if (c) s.add(c); }
    return s;
  }
  isConnected(e) {
    if (isStorage(e.type)) return true;
    for (const c of this.netCompsOf(e)) if (this.storageComps.has(c)) return true;
    return false;
  }
  isConveyorLinked(e) {
    for (const [x, z] of this.perimeter(e)) { const c = this.convComp[key(x, z)]; if (c && this.convStorageComps.has(c)) return true; }
    return false;
  }
  hasRoadAccess(e) { return this.netCompsOf(e).size > 0; }

  // Biaya melangkah ke tile (Infinity = terhalang)
  stepCost(x, z, roadOnly) {
    if (!inBounds(x, z)) return Infinity;
    const id = this.occ[key(x, z)];
    // Jalan desa publik tetap bisa dilalui walau wilayahnya belum dibeli
    if (!this.isUnlocked(x, z) && !(id && this.game.state.entities[id]?.public)) return Infinity;
    if (!id) return roadOnly ? Infinity : 2;
    const t = this.game.state.entities[id]?.type;
    if (isNetwork(t)) return 1;
    if (roadOnly) return Infinity;
    if (t === 'field') return 2.5;
    if (isWalkable(t)) return 2;
    return Infinity;
  }

  // Tile tujuan untuk mendekati entitas: lahan (bisa diinjak) atau tile sekeliling bangunan
  approachTiles(e, roadOnly = false) {
    if (!roadOnly && e.type === 'field') return this.tilesFor(e.type, e.x, e.z, e.rot);
    return this.perimeter(e).filter(([x, z]) => this.stepCost(x, z, roadOnly) < Infinity);
  }

  // A* dari (sx,sz) ke salah satu tile goal. Mengembalikan array tile [{x,z}] tanpa start, atau null.
  findPath(sx, sz, goals, roadOnly = false, maxNodes = 4000) {
    if (!goals.length) return null;
    const goalSet = new Set(goals.map(([x, z]) => key(x, z)));
    const start = key(sx, sz);
    if (goalSet.has(start)) return [];
    const h = (k) => { const x = k % GRID, z = (k / GRID) | 0; let m = Infinity; for (const [gx, gz] of goals) { const d = Math.abs(gx - x) + Math.abs(gz - z); if (d < m) m = d; } return m; };
    const g = new Map([[start, 0]]); const came = new Map();
    const open = new Heap(); open.push(start, h(start));
    let n = 0;
    while (open.size && n++ < maxNodes) {
      const cur = open.pop();
      if (goalSet.has(cur)) {
        const path = []; let c = cur;
        while (c !== start) { path.push({ x: c % GRID, z: (c / GRID) | 0 }); c = came.get(c); }
        return path.reverse();
      }
      const cx = cur % GRID, cz = (cur / GRID) | 0;
      for (const [nx, nz] of [[cx + 1, cz], [cx - 1, cz], [cx, cz + 1], [cx, cz - 1]]) {
        if (!inBounds(nx, nz)) continue;
        const nk = key(nx, nz);
        const cost = goalSet.has(nk) ? 1 : this.stepCost(nx, nz, roadOnly);
        if (cost === Infinity) continue;
        const ng = g.get(cur) + cost;
        if (ng < (g.get(nk) ?? Infinity)) { g.set(nk, ng); came.set(nk, cur); open.push(nk, ng + h(nk)); }
      }
    }
    return null;
  }

  pathTo(sx, sz, e, roadOnly = false) { return this.findPath(sx, sz, this.approachTiles(e, roadOnly), roadOnly); }

  nearestStoragePath(sx, sz, roadOnly = false) {
    const stores = Object.values(this.game.state.entities).filter((e) => isStorage(e.type));
    const goals = stores.flatMap((s) => this.approachTiles(s, roadOnly));
    return this.findPath(sx, sz, goals, roadOnly);
  }
}
