import { GRID } from '../core/constants.js';
import { VEHICLES } from '../data/vehicles.js';
import { ITEMS } from '../data/items.js';
import { RESEARCH } from '../data/research.js';
import { SPOTS } from '../data/town.js';
import { isStorage } from '../data/buildings.js';
import { cargoTotal, cargoAdd } from './cargo.js';

// Kendaraan: pikap & traktor dikendarai Manajer, Truk Antar berjalan otomatis dengan sopir.
// Semua kendaraan bergerak di peta dunia (pertanian + desa) dan punya kapasitas muatan nyata.
export class VehicleSystem {
  constructor(game) { this.game = game; }
  get list() { return this.game.state.vehicles; }
  get(id) { return this.list.find((v) => v.id === id); }
  count(type) { return this.list.filter((v) => v.type === type).length; }
  cap(v) { return VEHICLES[v.type].cap; }
  free(v) { return Math.max(0, this.cap(v) - cargoTotal(v.cargo)); }

  check(type) {
    const d = VEHICLES[type]; const g = this.game;
    if (!d) return { ok: false, msg: 'Kendaraan tidak dikenal' };
    if (g.state.level < d.level) return { ok: false, msg: `Butuh level ${d.level}` };
    if (d.research && !g.research.has(d.research)) return { ok: false, msg: `Butuh riset ${RESEARCH[d.research].name}` };
    if (this.count(type) >= d.max) return { ok: false, msg: `Maksimal ${d.max} ${d.name}` };
    if (!g.economy.canAfford(d.cost)) return { ok: false, msg: 'Uang tidak cukup' };
    return { ok: true };
  }

  // Tempat parkir: tile kendaraan di dekat gudang (jalan diutamakan), cadangan: jalan desa
  homeSpot(mode = 'vehicle') {
    const g = this.game;
    for (const st of Object.values(g.state.entities).filter((e) => isStorage(e.type))) {
      for (const [x, z] of g.grid.approachTiles(st, true)) if (g.world.cost(x, z, mode) < Infinity) return [x, z];
      for (const [x, z] of g.grid.perimeter(st)) if (g.world.cost(x, z, mode) < Infinity) return [x, z];
    }
    return g.world.nearestStandable(30, 15, mode, 8) || [36, 15];
  }

  buy(type) {
    const c = this.check(type); if (!c.ok) return c;
    const g = this.game; const d = VEHICLES[type];
    g.economy.spend(d.cost, 'vehicles');
    let [x, z] = this.homeSpot(d.mode);
    // cari tempat parkir yang tidak berdempetan dengan kendaraan lain (jarak ≥ 2 tile)
    const free = (px, pz) => g.world.cost(px, pz, d.mode) < Infinity && this.list.every((v) => Math.hypot(v.x - (px + 0.5), v.z - (pz + 0.5)) >= 1.9);
    if (!free(x, z)) {
      let found = null;
      for (let r = 1; r <= 8 && !found; r++) for (let dz = -r; dz <= r && !found; dz++) for (let dx = -r; dx <= r && !found; dx++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r && free(x + dx, z + dz)) found = [x + dx, z + dz];
      if (found) [x, z] = found;
    }
    const v = { id: g.state.nextId++, type, x: x + 0.5, z: z + 0.5, dir: Math.PI / 2, cargo: {}, driver: null, state: 'parked', path: [], timer: 0, msg: 'Parkir', trips: 0, earned: 0 };
    this.list.push(v);
    g.progression.addXp(Math.round(d.cost / 60));
    g.events.emit('vehicleBought', { id: v.id, type });
    return { ok: true, vehicle: v };
  }

  sell(id) {
    const v = this.get(id); const g = this.game;
    if (!v) return { ok: false, msg: 'Kendaraan tidak ditemukan' };
    if (v.driver === 'manager') return { ok: false, msg: 'Turun dari kendaraan dulu' };
    if (cargoTotal(v.cargo) > 0) return { ok: false, msg: 'Kosongkan muatan dulu' };
    if (v.state !== 'parked') return { ok: false, msg: 'Kendaraan sedang dalam perjalanan' };
    if (typeof v.driver === 'number') { const w = g.workers.get(v.driver); if (w) g.workers.leaveVehicle(w); }
    this.game.state.vehicles = this.list.filter((x) => x !== v);
    g.economy.earn(Math.floor(VEHICLES[v.type].cost * 0.5), 'refund');
    return { ok: true };
  }

  // Kendaraan pemain di sekitar titik (untuk jual/muat dari bak yang diparkir)
  nearbyPlayerVehicles(x, z, r = 4) {
    return this.list.filter((v) => VEHICLES[v.type].drivable && Math.hypot(v.x - x, v.z - z) <= r);
  }

  resetTransient() {
    for (const v of this.list) {
      v.path = []; v._res = null;
      if (v.driver === 'manager' && this.game.state.manager.vehicleId !== v.id) v.driver = null;
      if (typeof v.driver === 'number' && !this.game.workers.get(v.driver)) v.driver = null;
      if (!this.game.world.canStand(v.x, v.z, VEHICLES[v.type].mode)) this.unstuck(v);
      if (v.type === 'delivery' && v.state !== 'parked') { v.state = 'return'; v.timer = 0; }
    }
  }

  unstuck(v) {
    const t = this.game.world.nearestStandable(Math.floor(v.x), Math.floor(v.z), VEHICLES[v.type].mode, 12) || this.homeSpot(VEHICLES[v.type].mode);
    v.x = t[0] + 0.5; v.z = t[1] + 0.5;
  }

  // Gerak mengikuti jalur tile
  follow(v, dt, speedMul = 1) {
    const d = VEHICLES[v.type]; let rem = dt / 1000;
    while (rem > 0 && v.path.length) {
      const n = v.path[0];
      const onRoad = this.game.world.cost(Math.floor(v.x), Math.floor(v.z), d.mode) <= 1;
      const sp = (onRoad ? d.speedRoad : d.speedOff) * speedMul;
      const dx = n.x + 0.5 - v.x, dz = n.z + 0.5 - v.z, dist = Math.hypot(dx, dz);
      if (dist > 1e-3) v.dir = Math.atan2(dx, dz);
      if (sp * rem >= dist) { v.x = n.x + 0.5; v.z = n.z + 0.5; v.path.shift(); rem -= dist / sp; }
      else { v.x += dx / dist * sp * rem; v.z += dz / dist * sp * rem; rem = 0; }
    }
    v.moving = v.path.length > 0;
    return !v.path.length;
  }

  // ---------- Truk Antar otomatis ----------
  policy() { return this.game.state.delivery; }
  wantsItem(id) {
    const p = this.policy(); const cat = ITEMS[id]?.category;
    if (!cat || cat === 'supply') return false;
    if (p.mode === 'crops') return cat === 'crop';
    if (p.mode === 'products') return cat === 'product';
    if (p.mode === 'custom') return !!p.items[id];
    return true;
  }
  // Jumlah yang boleh dikirim per barang (menyisakan stok minimum untuk pabrik/kontrak)
  sendable() {
    const inv = this.game.state.inventory; const keep = Math.max(0, this.policy().keep | 0);
    const out = {};
    for (const [id, n] of Object.entries(inv)) if (this.wantsItem(id) && n - keep > 0) out[id] = n - keep;
    return out;
  }
  storageTile(v) {
    const g = this.game;
    const st = Object.values(g.state.entities).filter((e) => isStorage(e.type));
    let best = null, bd = Infinity;
    for (const s of st) for (const [x, z] of g.grid.approachTiles(s, true).concat(g.grid.perimeter(s))) {
      if (g.world.cost(x, z, 'vehicle') === Infinity) continue;
      const d = Math.abs(x - v.x) + Math.abs(z - v.z); if (d < bd) { bd = d; best = [x, z]; }
    }
    return best;
  }
  nearStorage(v) { const t = this.storageTile(v); return t && Math.hypot(t[0] + 0.5 - v.x, t[1] + 0.5 - v.z) < 1.6; }

  goTo(v, tx, tz, state, msg) {
    const p = this.game.world.route(v.x, v.z, tx, tz, 'vehicle');
    if (!p) { v.msg = 'Jalur kendaraan terhambat — butuh jalan ke gudang/pasar'; v.blocked = true; return false; }
    v.blocked = false; v.path = p; v.state = state; v.msg = msg; return true;
  }

  updateDelivery(v, dt) {
    const g = this.game; const d = VEHICLES.delivery;
    v.timer -= dt;
    const driver = typeof v.driver === 'number' ? g.workers.get(v.driver) : null;
    switch (v.state) {
      case 'parked': {
        if (!driver) { v.msg = 'Menunggu sopir (tugaskan pekerja sebagai Sopir)'; return; }
        if (v.timer > 0) return;
        v.timer = 4000;
        const send = this.sendable(); const units = Object.values(send).reduce((a, n) => a + n, 0);
        if (cargoTotal(v.cargo) > 0) { this.goTo(v, SPOTS.dock[0], SPOTS.dock[1], 'toMarket', 'Menuju Pasar Desa'); return; }
        if (units < Math.min(10, d.cap)) { v.msg = 'Menunggu barang untuk dikirim'; return; }
        if (!this.nearStorage(v)) { const t = this.storageTile(v); if (t) this.goTo(v, t[0], t[1], 'toWarehouse', 'Menuju gudang'); return; }
        v.state = 'loading'; v.timer = 2500; v.msg = 'Memuat barang dari gudang';
        return;
      }
      case 'toWarehouse':
        if (this.follow(v, dt)) { v.state = 'parked'; v.timer = 0; }
        return;
      case 'loading': {
        if (v.timer > 0) return;
        // Muat barang paling bernilai lebih dulu
        const send = this.sendable();
        const ids = Object.keys(send).sort((a, b) => g.market.price(b) - g.market.price(a));
        for (const id of ids) {
          const n = Math.min(send[id], this.free(v)); if (n <= 0) break;
          if (g.inventory.remove(id, n)) cargoAdd(v.cargo, id, n);
        }
        if (!cargoTotal(v.cargo)) { v.state = 'parked'; v.timer = 5000; return; }
        this.goTo(v, SPOTS.dock[0], SPOTS.dock[1], 'toMarket', `Mengantar ${cargoTotal(v.cargo)} unit ke Pasar Desa`);
        return;
      }
      case 'toMarket':
        if (this.follow(v, dt)) { v.state = 'selling'; v.timer = 3000; v.msg = 'Bongkar muat di dermaga pasar'; }
        return;
      case 'selling': {
        if (v.timer > 0) return;
        const r = g.market.sellCargo(v.cargo);
        v.trips++; v.earned += r.total;
        g.state.stats.deliveries = (g.state.stats.deliveries || 0) + 1;
        if (driver) g.workers.gainXp(driver, 3);
        g.events.emit('delivery', { id: v.id, units: r.units, total: r.total });
        const t = this.storageTile(v);
        if (!t || !this.goTo(v, t[0], t[1], 'return', 'Kembali ke pertanian')) { v.state = 'parked'; v.timer = 3000; }
        return;
      }
      case 'return':
        if (!v.path.length) { const t = this.storageTile(v); if (!t || !this.goTo(v, t[0], t[1], 'return', 'Kembali ke pertanian')) { v.state = 'parked'; return; } }
        if (this.follow(v, dt)) { v.state = 'parked'; v.timer = 6000; v.msg = 'Parkir di gudang'; }
        return;
    }
  }

  update(dt) {
    for (const v of this.list) {
      if (v.type === 'delivery') this.updateDelivery(v, dt);
      else if (v.driver !== 'manager') v.moving = false;
    }
  }

  // Ringkasan untuk masalah/UI
  problems() {
    const out = [];
    for (const v of this.list) if (v.type === 'delivery') {
      if (!v.driver && v.state === 'parked') out.push({ v, title: 'Truk Antar tanpa sopir', fix: 'Buka Pekerja dan ubah tugas satu pekerja menjadi Sopir.' });
      else if (v.blocked) out.push({ v, title: 'Truk Antar tidak bisa lewat', fix: 'Sambungkan gudang ke jalan desa dengan Jalan (kendaraan tidak bisa melewati lahan).' });
    }
    return out;
  }
}

export const isFarmTile = (x) => x < GRID;
