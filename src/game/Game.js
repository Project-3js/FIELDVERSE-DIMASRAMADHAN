import { EventBus } from '../core/EventBus.js';
import { makeRng } from '../core/utils.js';
import { REFUND_RATE, FIELD_BASE_COST, FIELD_STEP_COST, FIELD_MAX_COST } from '../core/constants.js';
import { BUILDINGS, isProduction, isMachine, isStorage, isNetwork } from '../data/buildings.js';
import { ITEMS } from '../data/items.js';
import { CROPS } from '../data/crops.js';
import { RESEARCH } from '../data/research.js';
import { createNewState, makeEntity, migrateState } from './GameState.js';
import { ManagerSystem } from '../systems/ManagerSystem.js';
import { WorldMap } from '../systems/WorldMap.js';
import { VehicleSystem } from '../systems/VehicleSystem.js';
import { VillagerSystem } from '../systems/VillagerSystem.js';
import { clockAt } from '../core/clock.js';
import { TutorialSystem } from '../systems/TutorialSystem.js';
import { GridSystem } from '../systems/GridSystem.js';
import { EconomySystem } from '../systems/EconomySystem.js';
import { InventorySystem } from '../systems/InventorySystem.js';
import { CropSystem } from '../systems/CropSystem.js';
import { MarketSystem } from '../systems/MarketSystem.js';
import { WorkerSystem } from '../systems/WorkerSystem.js';
import { ProductionSystem } from '../systems/ProductionSystem.js';
import { LogisticsSystem } from '../systems/LogisticsSystem.js';
import { AutomationSystem } from '../systems/AutomationSystem.js';
import { ResearchSystem } from '../systems/ResearchSystem.js';
import { ContractSystem } from '../systems/ContractSystem.js';
import { ExpansionSystem } from '../systems/ExpansionSystem.js';
import { ProgressionSystem } from '../systems/ProgressionSystem.js';
import { ProblemSystem } from '../systems/ProblemSystem.js';
import { EfficiencySystem } from '../systems/EfficiencySystem.js';

const MAX_STEP = 250; // ms; langkah simulasi dipecah agar stabil saat kecepatan tinggi

// Game: pusat logika (tanpa ketergantungan rendering) + API aksi untuk UI/input.
export class Game {
  constructor(state = createNewState(), seed = Date.now(), opts = {}) {
    this.state = migrateState(state);
    this.events = new EventBus();
    this.offline = false;
    this.rng = makeRng(seed);
    this.grid = new GridSystem(this);
    this.economy = new EconomySystem(this);
    this.inventory = new InventorySystem(this);
    this.research = new ResearchSystem(this);
    this.crops = new CropSystem(this);
    this.market = new MarketSystem(this);
    this.automation = new AutomationSystem(this);
    this.workers = new WorkerSystem(this);
    this.production = new ProductionSystem(this);
    this.logistics = new LogisticsSystem(this);
    this.contracts = new ContractSystem(this);
    this.expansion = new ExpansionSystem(this);
    this.progression = new ProgressionSystem(this);
    this.problems = new ProblemSystem(this);
    this.efficiency = new EfficiencySystem(this);
    this.manager = new ManagerSystem(this);
    this.world = new WorldMap(this);
    this.vehicles = new VehicleSystem(this);
    this._mods = null;
    this.events.on('researchDone', () => { this._mods = null; this.automation.dirty = true; });
    this.grid.rebuild();
    for (const e of Object.values(state.entities)) if (isProduction(e.type)) this.production.init(e);
    this.logistics.syncTrucks();
    this.workers.resetTransient();
    this.logistics.resetTransient();
    this.vehicles.resetTransient();
    this.manager.resetTransient();
    this.automation.recompute();
    // Warga dibuat setelah dunia siap (posisi awal mengikuti jam saat ini)
    this.villagers = new VillagerSystem(this, opts.villagers ?? 22);
    this.tutorial = new TutorialSystem(this);
    if (this.state.missionsV !== 2) { this.progression.syncGoalsSilently(); this.state.missionsV = 2; }
  }

  // Jam dunia (pagi/siang/sore/malam) dari waktu simulasi
  clock() { return clockAt(this.state.simTime); }

  // Pengubah gameplay dari riset
  mods() {
    if (this._mods) return this._mods;
    const h = (id) => this.state.researched.includes(id);
    this._mods = {
      yieldMult: 1 + (h('seeds_1') ? 0.15 : 0) + (h('seeds_2') ? 0.15 : 0),
      storageMult: 1 + (h('storage_1') ? 0.3 : 0) + (h('storage_2') ? 0.3 : 0),
      sprinklerRadius: h('irrigation_2') ? 3 : 2,
      irrigationBonus: h('irrigation_2') ? 0.45 : 0.3,
      workerEff: 1 + (h('worker_training') ? 0.2 : 0),
      machineWear: h('machine_maint') ? 0.5 : 1,
      sellMult: h('market_insight') ? 1.1 : 1,
      truckSpeed: h('truck_upgrade') ? 1.5 : 1,
      truckCapBonus: h('truck_upgrade') ? 10 : 0,
      autoProduction: h('auto_production'),
    };
    return this._mods;
  }

  // ---------- Loop ----------
  update(realDt) {
    const dt = realDt * this.state.speed;
    if (dt <= 0) return;
    this.state.playTimeMs += realDt;
    // Manajer dikendalikan pemain: bergerak dengan waktu nyata agar kontrol tetap nyaman di kecepatan 2×/3×
    this.manager.update(realDt);
    let left = Math.min(dt, 5000);
    while (left > 0) { const step = Math.min(MAX_STEP, left); this.tick(step); left -= step; }
  }

  tick(dt) {
    this.state.simTime += dt;
    this.economy.updateUpkeep(dt);
    this.automation.update(dt);
    this.crops.update(dt);
    this.workers.update(dt);
    this.production.update(dt);
    this.logistics.update(dt);
    this.vehicles.update(dt);
    this.villagers.update(dt);
    this.research.update(dt);
    this.tutorial.update(dt);
    this.market.update(dt);
    this.contracts.update(dt);
    this.progression.update(dt);
    this.problems.update(dt);
    this.efficiency.update(dt);
  }

  // Progres offline: tanaman, mesin, pabrik otomatis, riset. Pekerja beristirahat (tanpa gaji).
  simulateOffline(ms) {
    const before = { harvested: this.state.stats.harvested, produced: this.state.stats.produced, researched: this.state.researched.length };
    const readyBefore = this.fieldsReady();
    const STEP = 5000;
    let left = ms;
    const simTime = this.state.simTime;
    this.offline = true;
    while (left > 0) {
      const dt = Math.min(STEP, left);
      this.economy.updateUpkeep(dt);
      this.automation.update(dt);
      this.crops.update(dt);
      this.production.update(dt, true);
      this.logistics.flushConveyors();
      this.logistics.offlineFlush();
      this.research.update(dt);
      left -= dt;
    }
    this.offline = false;
    this.state.simTime = simTime; // kontrak & pasar tidak berjalan saat offline
    return {
      ms,
      readyFields: this.fieldsReady() - readyBefore,
      totalReady: this.fieldsReady(),
      harvested: this.state.stats.harvested - before.harvested,
      produced: this.state.stats.produced - before.produced,
      researched: this.state.researched.length - before.researched,
    };
  }

  // ---------- Query ----------
  entitiesOf(type) { return Object.values(this.state.entities).filter((e) => e.type === type); }
  countType(type) { let n = 0; for (const e of Object.values(this.state.entities)) if (e.type === type) n++; return n; }
  countProduction() { let n = 0; for (const e of Object.values(this.state.entities)) if (isProduction(e.type) && e.type !== 'composter') n++; return n; }
  fieldsReady() { return Object.values(this.state.entities).filter((e) => e.type === 'field' && this.crops.isReady(e)).length; }
  get(id) { return this.state.entities[id]; }

  isBuildingUnlocked(type) {
    const d = BUILDINGS[type];
    return !!d && this.state.level >= d.level && (!d.unlock || this.research.has(d.unlock));
  }
  // Barang dapat diperoleh saat ini (untuk kontrak & tren)
  isItemAvailable(id) {
    if (CROPS[id]) return this.crops.isUnlocked(id);
    return Object.entries(BUILDINGS).some(([t, d]) => d.recipe?.out[id] && this.isBuildingUnlocked(t) && this.countType(t) > 0);
  }

  // ---------- Aksi pembangunan ----------
  build(type, x, z, rot = 0, extra = {}) {
    const d = BUILDINGS[type];
    if (!d) return { ok: false, msg: 'Objek tidak dikenal' };
    if (this.state.level < d.level) return { ok: false, msg: `Butuh level ${d.level}` };
    if (d.unlock && !this.research.has(d.unlock)) return { ok: false, msg: `Butuh riset ${RESEARCH[d.unlock].name}` };
    const v = this.grid.canPlace(type, x, z, rot);
    if (!v.ok) return { ok: false, msg: v.reason };
    const cost = this.buildCost(type);
    if (!this.economy.spend(cost, 'construction')) return { ok: false, msg: `Uang tidak cukup (butuh ${'F$ ' + cost.toLocaleString('id-ID')})` };
    const id = this.state.nextId++;
    const e = makeEntity(id, type, x, z, rot, { ...extra, paid: cost });
    this.state.entities[id] = e;
    if (isProduction(type)) this.production.init(e);
    this.afterLayoutChange();
    if (type === 'garage') this.logistics.syncTrucks();
    this.progression.addXp(Math.max(1, Math.round(cost / 60)));
    this.events.emit('built', { id, type });
    return { ok: true, id };
  }

  // Harga bangun: lahan makin mahal setelah lahan ke-4 (biaya ekspansi), bangunan lain tetap
  buildCost(type) {
    const d = BUILDINGS[type]; if (!d) return Infinity;
    if (type === 'field') return Math.min(FIELD_MAX_COST, FIELD_BASE_COST + FIELD_STEP_COST * Math.max(0, this.countType('field') - 4));
    return d.cost;
  }

  afterLayoutChange() { this.grid.rebuild(); this.automation.dirty = true; this.efficiency.cache = null; }

  remove(id) {
    const e = this.get(id); if (!e) return { ok: false, msg: 'Objek tidak ditemukan' };
    if (e.public) return { ok: false, msg: 'Jalan desa milik umum dan tidak bisa dihapus' };
    const d = BUILDINGS[e.type];
    // Jangan hilangkan barang diam-diam
    const buf = e.outBuf || e.buffer;
    if (buf && Object.values(buf).some((n) => n > 0)) {
      const total = Object.values(buf).reduce((a, n) => a + n, 0);
      if (this.inventory.free() < total) return { ok: false, msg: 'Buffer berisi barang dan gudang tidak cukup. Kosongkan dulu.' };
      for (const [it, n] of Object.entries(buf)) this.inventory.add(it, n);
    }
    if (isStorage(e.type)) {
      const capAfter = this.inventory.capacity() - Math.floor(d.capacity * this.mods().storageMult);
      if (this.inventory.used() > capAfter) return { ok: false, msg: 'Barang di gudang melebihi kapasitas tersisa. Jual barang terlebih dahulu.' };
    }
    if (e.type === 'research_lab' && this.state.currentResearch && this.research.labs() <= 1) return { ok: false, msg: 'Riset sedang berjalan di kantor ini' };
    if (BUILDINGS[e.type].housing && this.state.workers.length > this.workers.housing() - 3) return { ok: false, msg: 'Pekerja masih tinggal di sini. Berhentikan pekerja dulu.' };
    const t = this.state.trucks.find((x) => x.garageId === id && x.cargo);
    if (t) return { ok: false, msg: 'Truk masih membawa muatan. Tunggu sampai selesai.' };
    for (const w of this.state.workers) if (w.job?.id === id) { this.workers.release(w); w.state = 'idle'; w.job = null; w.path = []; }
    delete this.state.entities[id];
    this.economy.earn(Math.floor((e.paid ?? d.cost) * REFUND_RATE), 'refund');
    this.afterLayoutChange();
    if (e.type === 'garage') this.logistics.syncTrucks();
    this.events.emit('removed', { id, type: e.type });
    return { ok: true };
  }

  move(id, x, z, rot) {
    const e = this.get(id); if (!e) return { ok: false, msg: 'Objek tidak ditemukan' };
    if (e.public) return { ok: false, msg: 'Jalan desa milik umum dan tidak bisa dipindah' };
    rot = rot ?? e.rot;
    const v = this.grid.canPlace(e.type, x, z, rot, id);
    if (!v.ok) return { ok: false, msg: v.reason };
    if (e.x === x && e.z === z && e.rot === rot) return { ok: true };
    Object.assign(e, { x, z, rot });
    for (const w of this.state.workers) if (w.job?.id === id && w.state === 'move') { this.workers.release(w); w.state = 'idle'; w.job = null; w.path = []; }
    this.afterLayoutChange();
    this.events.emit('moved', { id });
    return { ok: true };
  }

  rotate(id) {
    const e = this.get(id); if (!e) return { ok: false, msg: 'Objek tidak ditemukan' };
    const nr = (e.rot + 1) % 4;
    const r = this.move(id, e.x, e.z, nr);
    if (!r.ok) return { ok: false, msg: 'Tidak cukup ruang untuk memutar: ' + r.msg };
    return r;
  }

  // ---------- Aksi pertanian ----------
  plantField(id, cropId) {
    const f = this.get(id); if (!f) return { ok: false, msg: 'Lahan tidak ditemukan' };
    return this.crops.plant(f, cropId, 'player');
  }

  harvestField(id) {
    const f = this.get(id);
    if (!f || f.type !== 'field') return { ok: false, msg: 'Bukan lahan' };
    if (!this.crops.isReady(f)) return { ok: false, msg: f.crop ? 'Belum siap panen' : 'Lahan kosong' };
    const qty = this.crops.expectedYield(f);
    if (this.inventory.free() < qty) { this.events.emit('storageFull', { id: f.crop, n: qty }); return { ok: false, msg: `Gudang penuh (butuh ${qty} ruang)` }; }
    const r = this.crops.takeHarvest(f);
    this.inventory.add(r.item, r.qty);
    if (f._res) f._res = null;
    this.events.emit('harvested', { id, item: r.item, qty: r.qty, quality: r.quality, source: 'player' });
    return { ok: true, ...r };
  }

  setPlannedCrop(id, cropId) {
    const f = this.get(id); if (!f || f.type !== 'field') return { ok: false, msg: 'Bukan lahan' };
    if (cropId && !this.crops.isUnlocked(cropId)) return { ok: false, msg: 'Tanaman belum dibuka' };
    f.plannedCrop = cropId || null; return { ok: true };
  }

  // ---------- Mesin & pabrik ----------
  toggleActive(id) {
    const e = this.get(id); if (!e) return { ok: false };
    if (isProduction(e.type)) e.active = e.active === false;
    else if (isMachine(e.type) || e.type === 'sprinkler') e.enabled = e.enabled === false;
    else return { ok: false, msg: 'Objek ini tidak bisa dimatikan' };
    this.automation.dirty = true;
    return { ok: true, on: e.enabled !== false && e.active !== false };
  }
  repair(id) { const e = this.get(id); return e && isMachine(e.type) ? this.automation.repair(e) : { ok: false, msg: 'Bukan mesin' }; }
  setMachineCrop(id, cropId) { const e = this.get(id); if (!e || e.type !== 'auto_planter') return { ok: false }; e.cropChoice = cropId || null; return { ok: true }; }

  setSpeed(s) { if ([0, 1, 2, 3].includes(s)) this.state.speed = s; }

  // Nilai bersih perusahaan (untuk statistik)
  netWorth() {
    let v = this.state.money;
    for (const [id, n] of Object.entries(this.state.inventory)) v += (ITEMS[id]?.price || 0) * n;
    for (const e of Object.values(this.state.entities)) v += BUILDINGS[e.type].cost * 0.5;
    return Math.round(v);
  }
}
export { isNetwork };
