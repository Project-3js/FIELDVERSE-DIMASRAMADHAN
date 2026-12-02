import { ITEMS, isStorable } from '../data/items.js';
import { BUILDINGS } from '../data/buildings.js';

// Inventaris perusahaan. Barang storable dibatasi kapasitas total gudang.
export class InventorySystem {
  constructor(game) { this.game = game; }
  get inv() { return this.game.state.inventory; }

  capacity() {
    let cap = 0;
    for (const e of Object.values(this.game.state.entities)) cap += BUILDINGS[e.type]?.capacity || 0;
    return Math.floor(cap * this.game.mods().storageMult);
  }
  used() {
    let u = 0;
    for (const [id, n] of Object.entries(this.inv)) if (isStorable(id)) u += n;
    return u;
  }
  free() { return Math.max(0, this.capacity() - this.used()); }
  count(id) { return this.inv[id] || 0; }
  has(id, n) { return this.count(id) >= n; }
  hasAll(map) { return Object.entries(map).every(([id, n]) => this.has(id, n)); }

  // Menambah barang. partial=true: tambahkan sebanyak muat. Mengembalikan jumlah yang benar-benar ditambahkan.
  add(id, n, partial = false) {
    if (!ITEMS[id] || !Number.isFinite(n) || n <= 0) return 0;
    n = Math.floor(n);
    let amt = n;
    if (isStorable(id)) {
      const f = this.free();
      if (f < n) {
        if (!partial || f <= 0) { this.game.events.emit('storageFull', { id, n }); return 0; }
        amt = f;
        this.game.events.emit('storageFull', { id, n: n - f });
      }
    }
    this.inv[id] = this.count(id) + amt;
    this.game.events.emit('inventory', { id, delta: amt });
    return amt;
  }

  remove(id, n) {
    if (!Number.isFinite(n) || n <= 0) return false;
    if (this.count(id) < n) return false;
    this.inv[id] -= n;
    if (this.inv[id] <= 0) this.inv[id] = 0;
    this.game.events.emit('inventory', { id, delta: -n });
    return true;
  }
  removeAll(map) {
    if (!this.hasAll(map)) return false;
    for (const [id, n] of Object.entries(map)) this.remove(id, n);
    return true;
  }
}
