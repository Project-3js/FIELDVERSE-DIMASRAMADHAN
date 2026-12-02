import { SAVE_VERSION, START_MONEY, CHUNK, GRID, VILLAGE_ROAD_Z } from '../core/constants.js';
import { BUILDINGS } from '../data/buildings.js';
import { GOALS } from '../data/goals.js';
import { ITEMS } from '../data/items.js';
import { createManager } from '../systems/ManagerSystem.js';
import { createTutorial } from '../systems/TutorialSystem.js';

// Membuat state awal permainan baru. State hanya berisi data murni (bisa di-JSON-kan).
export function createNewState(now = Date.now()) {
  const demand = {};
  for (const id of Object.keys(ITEMS)) demand[id] = 1;
  const state = {
    version: SAVE_VERSION,
    createdAt: now,
    simTime: 0,
    speed: 1,
    money: START_MONEY,
    xp: 0,
    level: 1,
    inventory: { lettuce: 0 },
    seeds: { lettuce: 6, carrot: 2 },
    entities: {},
    nextId: 1,
    workers: [],
    trucks: [],
    researched: [],
    currentResearch: null,
    market: { demand, trend: null, nextDrift: 120000, nextTrend: 240000 },
    contracts: { offers: [], active: [], nextOffer: 5000, reputation: 0, nextId: 1 },
    unlockedChunks: [4],
    goalIndex: 0,
    stats: { planted: 0, harvested: 0, sold: 0, produced: 0, earned: 0, spent: 0, contracts: 0, contractsFailed: 0, watered: 0, managerDistance: 0, stallSales: 0, requestsDone: 0, deliveries: 0, tractorWork: 0 },
    manager: createManager(),
    vehicles: [],
    requests: { list: [], nextId: 1, next: 45000, contractCd: {} },
    delivery: { mode: 'crops', items: {}, keep: 10 },
    tutorial: createTutorial(true),
    missionsV: 2,
    onboarding: {},
    ledger: [],
    policy: { autoBuySeeds: true, useFertilizer: true },
    tutorialDone: false,
    playTimeMs: 0,
  };
  // Tata letak awal di wilayah tengah (tile 12..23)
  const o = CHUNK; // offset wilayah tengah
  const add = (type, x, z, rot = 0, extra = {}) => {
    const id = state.nextId++;
    state.entities[id] = makeEntity(id, type, o + x, o + z, rot, extra);
  };
  add('warehouse', 1, 1);
  for (let x = 0; x <= 9; x++) add('road', x, 3);
  add('field', 1, 4, 0, { plannedCrop: 'lettuce' });
  add('field', 4, 4, 0, { plannedCrop: 'lettuce' });
  add('tree', 10, 1); add('tree', 9, 0); add('flower_bed', 5, 1); add('flower_bed', 6, 1);
  ensureVillageRoad(state);
  return state;
}

export function makeEntity(id, type, x, z, rot = 0, extra = {}) {
  const e = { id, type, x, z, rot };
  if (type === 'field') Object.assign(e, { crop: null, growth: 0, growTotal: 0, wetMs: 0, fertilized: false, plannedCrop: null, wateredUntil: 0 });
  if (['auto_planter', 'auto_harvester'].includes(type)) Object.assign(e, { durability: 100, enabled: true, buffer: {}, cd: 0, cropChoice: null });
  return Object.assign(e, extra);
}

// Migrasi save lama ke versi terbaru (dipanggil saat Game dibuat)
// Jalan desa publik dari ujung jalan pertanian (x=22) sampai batas desa (x=35) di z=15.
// Tidak bisa dihapus/dipindah, dan tetap bisa dilalui walau wilayahnya belum dibeli.
export function ensureVillageRoad(s) {
  const occupied = new Set();
  for (const e of Object.values(s.entities)) {
    const d = BUILDINGS[e.type]; const w = e.rot % 2 ? d.h : d.w, h = e.rot % 2 ? d.w : d.h;
    for (let dz = 0; dz < h; dz++) for (let dx = 0; dx < w; dx++) occupied.add(`${e.x + dx},${e.z + dz}`);
  }
  for (let x = 22; x < GRID; x++) {
    if (occupied.has(`${x},${VILLAGE_ROAD_Z}`)) continue;
    const id = s.nextId++;
    s.entities[id] = makeEntity(id, 'road', x, VILLAGE_ROAD_Z, 0, { public: true });
  }
}

// Urutan misi versi 2 (untuk memetakan progres misi save lama ke daftar misi baru)
const GOALS_V2 = ['plant1', 'walk', 'harvest1', 'sell1', 'water1', 'fields4', 'contract1', 'house', 'hire', 'lab', 'water', 'factory', 'produce5', 'region', 'automate', 'trucks', 'workers6', 'money10k', 'regions4', 'earn100k', 'regions9'];

export function migrateState(s) {
  if (!s.version || s.version < 2) {
    if (!s.manager) s.manager = createManager();
    const i = s.goalIndex || 0; // dua misi karakter disisipkan di indeks 1 dan 4
    s.goalIndex = i + (i >= 1 ? 1 : 0) + (i >= 3 ? 1 : 0);
    s.stats.watered = s.stats.watered || 0; s.stats.managerDistance = s.stats.managerDistance || 0;
    for (const e of Object.values(s.entities)) if (e.type === 'field' && e.wateredUntil === undefined) e.wateredUntil = 0;
    s.version = 2;
  }
  if (s.version < 3) {
    const m = s.manager || (s.manager = createManager());
    m.bag = m.bag || {};
    if (m.carry && m.carry.qty > 0) m.bag[m.carry.item] = (m.bag[m.carry.item] || 0) + m.carry.qty;
    delete m.carry; m.vehicleId = null;
    s.vehicles = s.vehicles || [];
    s.requests = s.requests || { list: [], nextId: 1, next: 45000, contractCd: {} };
    s.delivery = s.delivery || { mode: 'crops', items: {}, keep: 10 };
    Object.assign(s.stats, { stallSales: s.stats.stallSales || 0, requestsDone: s.stats.requestsDone || 0, deliveries: s.stats.deliveries || 0, tractorWork: s.stats.tractorWork || 0 });
    const oldId = GOALS_V2[s.goalIndex || 0];
    const ni = oldId ? GOALS.findIndex((g) => g.id === oldId) : GOALS.length;
    s.goalIndex = ni < 0 ? s.goalIndex : ni;
    ensureVillageRoad(s);
    s.version = 3;
  }
  if (!s.manager) s.manager = createManager();
  if (!s.manager.bag) s.manager.bag = {};
  // Tutorial interaktif: pemain lama (level ≥ 3) dianggap sudah selesai, sisanya mulai tutorial
  if (!s.tutorial) { const fresh = s.level < 3; s.tutorial = createTutorial(fresh); if (!fresh) s.tutorial.completed = true; }
  return s;
}
