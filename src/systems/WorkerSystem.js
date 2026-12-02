import { WORKER_CARRY, WORKER_WAGE_PER_MIN, WORKER_HIRE_COST, HOUSE_CAPACITY, FACTORY_BUFFER_CAP, WATER_DURATION, SUPERVISE_BONUS, WORKER_MAX_LEVEL } from '../core/constants.js';
import { makeLook, LEVEL_XP, levelBonus, trainCost } from '../data/characters.js';
import { footprint } from './GridSystem.js';
import { GRID } from '../core/constants.js';
import { chunkIndexOf } from '../core/utils.js';
import { BUILDINGS, isProduction, isMachine, isNetwork } from '../data/buildings.js';
import { WORKER_NAMES } from '../data/names.js';
import { CROPS } from '../data/crops.js';

export const TASKS = {
  farm: { name: 'Tani', desc: 'Menanam & memanen lahan' },
  transport: { name: 'Angkut', desc: 'Mengangkut hasil pabrik & mesin ke gudang' },
  factory: { name: 'Operator', desc: 'Bekerja di pabrik sebagai operator' },
  mechanic: { name: 'Montir', desc: 'Merawat & memperbaiki mesin otomatis' },
  driver: { name: 'Sopir', desc: 'Mengemudikan Truk Antar ke Pasar Desa' },
  idle: { name: 'Istirahat', desc: 'Tidak bekerja (tetap digaji)' },
};

// Pekerja dengan state machine: idle → move → work → (carry) → deposit.
export class WorkerSystem {
  constructor(game) { this.game = game; this.onStrike = false; }
  get list() { return this.game.state.workers; }

  housing() {
    let n = 0;
    for (const e of Object.values(this.game.state.entities)) if (BUILDINGS[e.type]?.housing) n += HOUSE_CAPACITY;
    return n;
  }

  supervised(w) { return !!this.game.state.manager && this.game.manager.isSupervising(w); }
  efficiency(w) {
    return w.skill * this.game.mods().workerEff * (1 + this.game.automation.decorBonus) * (1 + levelBonus(w.level || 1)) * (this.supervised(w) ? 1 + SUPERVISE_BONUS : 1);
  }

  // Progres keterampilan: setiap pekerjaan selesai memberi XP
  gainXp(w, n = 1) {
    w.jobs = (w.jobs || 0) + 1;
    w.xp = (w.xp || 0) + n;
    while ((w.level || 1) < WORKER_MAX_LEVEL && w.xp >= LEVEL_XP[(w.level || 1) + 1]) {
      w.level = (w.level || 1) + 1;
      this.game.events.emit('workerLevel', { id: w.id, level: w.level });
      this.game.events.emit('toast', { text: `${w.name} naik ke level ${w.level}!`, kind: 'good' });
    }
  }
  train(id) {
    const w = this.get(id); if (!w) return { ok: false, msg: 'Pekerja tidak ditemukan' };
    if (w.level >= WORKER_MAX_LEVEL) return { ok: false, msg: 'Sudah level maksimal' };
    const c = trainCost(w.level);
    if (!this.game.economy.spend(c, 'workers')) return { ok: false, msg: 'Uang tidak cukup untuk pelatihan' };
    w.level++; w.xp = Math.max(w.xp, LEVEL_XP[w.level]);
    this.game.events.emit('workerLevel', { id: w.id, level: w.level });
    return { ok: true, cost: c };
  }

  hire() {
    if (this.list.length >= this.housing()) return { ok: false, msg: 'Rumah pekerja penuh. Bangun Rumah Pekerja lagi.' };
    if (!this.game.economy.spend(WORKER_HIRE_COST, 'workers')) return { ok: false, msg: 'Uang tidak cukup untuk merekrut' };
    const s = this.game.state;
    const used = new Set(this.list.map((w) => w.name));
    const name = WORKER_NAMES.find((n) => !used.has(n)) || `Pekerja ${s.nextId}`;
    const home = Object.values(s.entities).find((e) => BUILDINGS[e.type]?.housing);
    const spawn = home ? (this.game.grid.approachTiles(home)[0] || [home.x, home.z]) : [12, 12];
    const w = {
      id: s.nextId++, name, skill: Math.round((0.85 + this.game.rng() * 0.3) * 100) / 100,
      task: 'farm', priority: 'harvest', area: -1,
      x: spawn[0] + 0.5, z: spawn[1] + 0.5, state: 'idle', path: [], job: null, carry: null,
      timer: 0, think: 0, idleMs: 0, workMs: 0, msg: 'Menunggu tugas',
      look: makeLook(s.nextId * 31 + this.list.length), level: 1, xp: 0, jobs: 0, hiredAt: s.simTime,
    };
    this.list.push(w);
    this.game.events.emit('workerHired', { id: w.id });
    return { ok: true, worker: w };
  }

  fire(id) {
    const w = this.get(id); if (!w) return { ok: false, msg: 'Pekerja tidak ditemukan' };
    this.release(w);
    this.game.state.workers = this.list.filter((x) => x.id !== id);
    this.game.events.emit('workerFired', { id });
    return { ok: true };
  }

  get(id) { return this.list.find((w) => w.id === id); }

  // Spesialisasi pekerja terbuka bertahap mengikuti fasilitas yang dimiliki
  taskUnlock(task) {
    const g = this.game; const ents = Object.values(g.state.entities);
    const hasFactory = ents.some((e) => BUILDINGS[e.type]?.recipe);
    const hasMachine = ents.some((e) => isMachine(e.type));
    switch (task) {
      case 'transport': return hasFactory || hasMachine ? { ok: true } : { ok: false, msg: 'Terbuka setelah punya pabrik atau mesin otomatis' };
      case 'factory': return hasFactory ? { ok: true } : { ok: false, msg: 'Terbuka setelah membangun pabrik pertama' };
      case 'mechanic': return g.research.has('auto_planter') ? { ok: true } : { ok: false, msg: 'Terbuka setelah riset Penanam Otomatis' };
      case 'driver': return g.state.vehicles.some((v) => v.type === 'delivery') ? { ok: true } : { ok: false, msg: 'Terbuka setelah membeli Truk Antar' };
      default: return { ok: true };
    }
  }

  setTask(id, task) {
    const w = this.get(id); if (!w || !TASKS[task]) return { ok: false, msg: 'Tugas tidak valid' };
    const u = this.taskUnlock(task); if (!u.ok && w.task !== task) return { ok: false, msg: `${TASKS[task].name}: ${u.msg}` };
    this.release(w);
    w.task = task; w.state = 'idle'; w.path = []; w.job = null; w.think = 0;
    return { ok: true };
  }

  // Lepaskan reservasi lahan/pabrik milik pekerja
  // Sopir turun dari truk: kembali ke tile pertanian terdekat (atau gudang bila truk di desa)
  leaveVehicle(w) {
    const g = this.game;
    for (const v of g.state.vehicles) { if (v.driver === w.id) v.driver = null; if (v._res === w.id) v._res = null; }
    let t = g.world.nearestStandable(Math.floor(w.x), Math.floor(w.z), 'walk', 3);
    if (!t || t[0] >= GRID) {
      const st = Object.values(g.state.entities).find((e) => BUILDINGS[e.type]?.capacity);
      t = st ? (g.grid.approachTiles(st)[0] || [st.x, st.z]) : [17, 15];
    }
    w.x = t[0] + 0.5; w.z = t[1] + 0.5; w.state = 'idle'; w.job = null; w.path = []; w.think = 0;
  }

  release(w) {
    const ents = this.game.state.entities;
    if (w.state === 'drive') this.leaveVehicle(w);
    for (const v of this.game.state.vehicles || []) if (v._res === w.id) v._res = null;
    for (const e of Object.values(ents)) {
      if (e._res === w.id) e._res = null;
      if (e.operatorId === w.id) e.operatorId = null;
    }
  }

  inArea(w, e) { return w.area < 0 || chunkIndexOf(e.x, e.z) === w.area; }

  resetTransient() {
    for (const e of Object.values(this.game.state.entities)) { e._res = null; e.operatorId = null; }
    for (const w of this.list) {
      w.state = 'idle'; w.path = []; w.job = null; w.think = 0; w.timer = 0;
      // migrasi save lama: tampilan & progres
      if (!w.look) w.look = makeLook(w.id * 31);
      if (!w.level) { w.level = 1; w.xp = 0; w.jobs = 0; }
    }
  }

  update(dt) {
    const s = this.game.state;
    // Gaji
    const wage = this.list.length * WORKER_WAGE_PER_MIN * dt / 60000;
    this.onStrike = this.list.length > 0 && !this.game.economy.drain(wage, 'wages');
    for (const w of this.list) {
      const eff = this.efficiency(w);
      if (this.onStrike) { w.state = 'idle'; w.msg = 'Mogok: saldo tidak cukup untuk gaji'; this.release(w); w.idleMs += dt; continue; }
      switch (w.state) {
        case 'idle':
        case 'blocked':
          w.idleMs += dt;
          w.think -= dt;
          if (w.think <= 0) { w.think = w.state === 'blocked' ? 2500 : 600; this.think(w); }
          break;
        case 'move': w.workMs += dt; this.step(w, dt, eff); break;
        case 'work':
          w.workMs += dt; w.timer -= dt * eff;
          if (w.timer <= 0) this.finish(w);
          break;
        case 'drive': {
          const v = s.vehicles.find((x) => x.driver === w.id);
          if (!v || w.task !== 'driver') { this.leaveVehicle(w); break; }
          w.workMs += dt; w.x = v.x; w.z = v.z;
          w.msg = v.msg || 'Di dalam Truk Antar';
          break;
        }
        case 'operate': {
          const f = s.entities[w.job?.id];
          if (!f || f.operatorId !== w.id || w.task !== 'factory' || f.active === false) {
            if (f && f.operatorId === w.id) f.operatorId = null;
            w.state = 'idle'; w.job = null; break;
          }
          if (f.running) w.workMs += dt; else w.idleMs += dt;
          w.msg = `Mengoperasikan ${BUILDINGS[f.type].name}`;
          break;
        }
      }
    }
  }

  tileOf(w) { return [Math.floor(w.x), Math.floor(w.z)]; }

  go(w, path, job, msg) {
    w.path = path; w.job = job; w.state = 'move'; w.msg = msg;
    if (!path.length) this.arrive(w);
  }

  step(w, dt, eff) {
    let remaining = dt / 1000;
    while (remaining > 0 && w.path.length) {
      const [tx, tz] = this.tileOf(w);
      const occ = this.game.grid.entityAt(tx, tz);
      const speed = 1.5 * eff * (occ && isNetwork(occ.type) ? 2 : occ?.type === 'field' ? 0.8 : 1);
      const n = w.path[0];
      const dx = n.x + 0.5 - w.x, dz = n.z + 0.5 - w.z;
      const dist = Math.hypot(dx, dz);
      const move = speed * remaining;
      if (move >= dist) { w.x = n.x + 0.5; w.z = n.z + 0.5; w.path.shift(); remaining -= dist / speed; }
      else { w.x += dx / dist * move; w.z += dz / dist * move; remaining = 0; }
      w.dir = Math.atan2(dx, dz);
    }
    if (!w.path.length) this.arrive(w);
  }

  arrive(w) {
    const j = w.job; const ents = this.game.state.entities;
    if (!j) { w.state = 'idle'; return; }
    const e = ents[j.id];
    if (j.kind === 'board') {
      const v = this.game.state.vehicles.find((x) => x.id === j.vid);
      if (v && !v.driver && Math.hypot(v.x - w.x, v.z - w.z) < 2.5) { v.driver = w.id; v._res = null; w.state = 'drive'; w.msg = 'Naik Truk Antar'; this.gainXp(w, 1); }
      else { if (v && v._res === w.id) v._res = null; w.state = 'idle'; }
      w.job = null; return;
    }
    if (j.kind !== 'deposit' && !e) { w.state = 'idle'; w.job = null; return; }
    if (e) { const f = footprint(e.type, e.rot); w.dir = Math.atan2(e.x + f.w / 2 - w.x, e.z + f.h / 2 - w.z); }
    switch (j.kind) {
      case 'harvest': w.state = 'work'; w.timer = 2500; w.msg = 'Memanen'; break;
      case 'plant': w.state = 'work'; w.timer = 2000; w.msg = 'Menanam'; break;
      case 'pickup': w.state = 'work'; w.timer = 1000; w.msg = 'Memuat barang'; break;
      case 'water': w.state = 'work'; w.timer = 1800; w.msg = 'Menyiram lahan'; break;
      case 'repair': w.state = 'work'; w.timer = 3000; w.msg = 'Memperbaiki mesin'; break;
      case 'deposit': w.state = 'work'; w.timer = 800; w.msg = 'Menyimpan ke gudang'; break;
      case 'operate':
        if (e.operatorId && e.operatorId !== w.id) { w.state = 'idle'; w.job = null; break; }
        e.operatorId = w.id; e._res = null; w.state = 'operate'; break;
      default: w.state = 'idle';
    }
  }

  finish(w) {
    const g = this.game; const j = w.job; const e = g.state.entities[j?.id];
    w.state = 'idle'; w.think = 0;
    if (!j) return;
    if (e && e._res === w.id) e._res = null;
    if (j.kind === 'harvest' && e && g.crops.isReady(e)) {
      const r = g.crops.takeHarvest(e);
      w.carry = { item: r.item, qty: r.qty };
      g.events.emit('harvested', { id: e.id, item: r.item, qty: r.qty, quality: r.quality, source: 'worker' });
      this.gainXp(w, 2);
      this.goDeposit(w);
    } else if (j.kind === 'plant' && e && !e.crop && e.plannedCrop) {
      const r = g.crops.plant(e, e.plannedCrop, 'worker');
      if (!r.ok) { w.state = 'blocked'; w.msg = r.msg; } else this.gainXp(w, 1);
    } else if (j.kind === 'water' && e && e.crop && !g.crops.isReady(e)) {
      e.wateredUntil = g.state.simTime + WATER_DURATION;
      g.state.stats.watered = (g.state.stats.watered || 0) + 1;
      g.events.emit('watered', { id: e.id, source: 'worker' });
      this.gainXp(w, 1);
    } else if (j.kind === 'repair' && e && e.durability < 100) {
      const cost = Math.round(g.automation.repairCost(e) * 0.5);
      if (g.economy.spend(cost, 'maintenance')) { e.durability = 100; if (e.status === 'broken') e.status = 'idle'; g.events.emit('repaired', { id: e.id }); this.gainXp(w, 3); }
      else { w.state = 'blocked'; w.msg = 'Uang tidak cukup untuk suku cadang'; }
    } else if (j.kind === 'pickup' && e) {
      const buf = e.buffer || e.outBuf || {};
      const item = Object.keys(buf).sort((a, b) => buf[b] - buf[a])[0];
      if (item && buf[item] > 0) {
        const qty = Math.min(WORKER_CARRY, buf[item]);
        buf[item] -= qty; if (buf[item] <= 0) delete buf[item];
        w.carry = { item, qty };
        this.gainXp(w, 1);
        this.goDeposit(w);
      }
    } else if (j.kind === 'deposit' && w.carry) {
      const added = g.inventory.add(w.carry.item, w.carry.qty, true);
      w.carry.qty -= added;
      if (w.carry.qty > 0) { w.state = 'blocked'; w.msg = 'Gudang penuh — menunggu ruang'; w.job = null; return; }
      w.carry = null;
      this.gainXp(w, 1);
    }
    if (w.state === 'idle') w.job = null;
  }

  goDeposit(w) {
    const [tx, tz] = this.tileOf(w);
    const path = this.game.grid.nearestStoragePath(tx, tz);
    if (!path) { w.state = 'blocked'; w.msg = 'Jalur ke gudang terhambat'; w.blockedPath = true; return; }
    w.blockedPath = false;
    this.go(w, path, { kind: 'deposit', id: 0 }, `Membawa ${w.carry.qty} barang ke gudang`);
  }

  // Mencari pekerjaan berikutnya
  think(w) {
    if (w.carry) {
      if (this.game.inventory.free() <= 0) { w.state = 'blocked'; w.msg = 'Gudang penuh — menunggu ruang'; return; }
      this.goDeposit(w); return;
    }
    w.state = 'idle';
    if (w.task === 'idle') { w.msg = 'Istirahat'; return; }
    const ok = w.task === 'farm' ? ((w.priority === 'plant' ? (this.tryPlant(w) || this.tryHarvest(w)) : (this.tryHarvest(w) || this.tryPlant(w))) || this.tryWater(w))
      : w.task === 'transport' ? this.tryPickup(w)
      : w.task === 'factory' ? this.tryOperate(w)
      : w.task === 'mechanic' ? this.tryRepair(w)
      : w.task === 'driver' ? this.tryBoard(w) : false;
    if (!ok && w.state === 'idle') w.msg = this.idleReason(w);
  }

  idleReason(w) {
    if (w.task === 'farm') return 'Tidak ada lahan yang perlu ditanam/dipanen';
    if (w.task === 'transport') return 'Tidak ada barang untuk diangkut';
    if (w.task === 'factory') return 'Semua pabrik sudah punya operator';
    if (w.task === 'mechanic') return 'Semua mesin dalam kondisi baik';
    if (w.task === 'driver') return this.game.state.vehicles.some((v) => v.type === 'delivery') ? 'Semua Truk Antar sudah punya sopir' : 'Belum ada Truk Antar (beli di menu Kendaraan)';
    return 'Menunggu';
  }

  nearest(w, list) {
    let best = null, bd = Infinity;
    for (const e of list) { const d = Math.abs(e.x - w.x) + Math.abs(e.z - w.z); if (d < bd) { bd = d; best = e; } }
    return best;
  }

  tryJob(w, candidates, kind, msg) {
    // Coba beberapa kandidat terdekat bila jalur terhambat
    const sorted = candidates.slice().sort((a, b) => (Math.abs(a.x - w.x) + Math.abs(a.z - w.z)) - (Math.abs(b.x - w.x) + Math.abs(b.z - w.z)));
    const [tx, tz] = this.tileOf(w);
    for (const e of sorted.slice(0, 4)) {
      const path = this.game.grid.pathTo(tx, tz, e);
      if (!path) { e._unreachable = this.game.state.simTime; continue; }
      e._res = w.id;
      this.go(w, path, { kind, id: e.id }, msg(e));
      return true;
    }
    if (sorted.length) { w.state = 'blocked'; w.msg = 'Jalur terhambat ke lokasi kerja'; w.blockedPath = true; }
    return false;
  }

  tryHarvest(w) {
    const g = this.game;
    const c = Object.values(g.state.entities).filter((e) => e.type === 'field' && g.crops.isReady(e) && !e._res && this.inArea(w, e));
    if (!c.length) return false;
    if (g.inventory.free() <= 0) { w.msg = 'Gudang penuh — tidak bisa memanen'; return false; }
    return this.tryJob(w, c, 'harvest', (e) => `Menuju lahan ${CROPS[e.crop].name}`);
  }

  tryPlant(w) {
    const g = this.game; const s = g.state;
    const c = Object.values(s.entities).filter((e) => e.type === 'field' && !e.crop && e.plannedCrop && !e._res && this.inArea(w, e)
      && g.crops.isUnlocked(e.plannedCrop) && ((s.seeds[e.plannedCrop] || 0) > 0 || (s.policy.autoBuySeeds && g.economy.canAfford(CROPS[e.plannedCrop].seedPrice))));
    if (!c.length) return false;
    return this.tryJob(w, c, 'plant', (e) => `Menuju lahan untuk menanam ${CROPS[e.plannedCrop].name}`);
  }

  // Sopir: berjalan ke Truk Antar yang belum punya sopir (harus berada di area pertanian)
  tryBoard(w) {
    const g = this.game;
    const c = g.state.vehicles.filter((v) => v.type === 'delivery' && !v.driver && !v._res && v.x < GRID);
    if (!c.length) return false;
    const [tx, tz] = this.tileOf(w);
    for (const v of c) {
      const goal = g.world.nearestStandable(Math.floor(v.x), Math.floor(v.z), 'walk', 3);
      if (!goal || goal[0] >= GRID) continue;
      const path = g.grid.findPath(tx, tz, [goal]);
      if (!path) continue;
      v._res = w.id;
      this.go(w, path, { kind: 'board', vid: v.id }, 'Menuju Truk Antar');
      return true;
    }
    w.state = 'blocked'; w.msg = 'Jalur ke Truk Antar terhambat'; return false;
  }

  // Menyiram lahan yang tidak terjangkau sprinkler (bonus tumbuh sementara)
  tryWater(w) {
    const g = this.game; const now = g.state.simTime;
    const c = Object.values(g.state.entities).filter((e) => e.type === 'field' && e.crop && !g.crops.isReady(e) && !e.irrigated
      && !(e.wateredUntil > now) && !e._res && this.inArea(w, e) && g.crops.remaining(e) > 60000);
    if (!c.length) return false;
    return this.tryJob(w, c, 'water', (e) => `Menuju lahan ${CROPS[e.crop].name} untuk menyiram`);
  }

  // Montir: memperbaiki mesin otomatis yang ketahanannya < 60%
  tryRepair(w) {
    const g = this.game;
    const c = Object.values(g.state.entities).filter((e) => isMachine(e.type) && e.durability < 60 && !e._res && this.inArea(w, e));
    if (!c.length) return false;
    return this.tryJob(w, c, 'repair', (e) => `Menuju ${BUILDINGS[e.type].name} untuk perawatan`);
  }

  tryPickup(w) {
    const g = this.game;
    const total = (b) => Object.values(b || {}).reduce((a, n) => a + n, 0);
    const c = Object.values(g.state.entities).filter((e) => (isProduction(e.type) || isMachine(e.type)) && total(e.outBuf || e.buffer) > 0 && !e._res && this.inArea(w, e));
    if (!c.length) return false;
    if (g.inventory.free() <= 0) { w.msg = 'Gudang penuh — tidak bisa mengangkut'; return false; }
    return this.tryJob(w, c, 'pickup', (e) => `Mengambil barang dari ${BUILDINGS[e.type].name}`);
  }

  tryOperate(w) {
    const g = this.game;
    const c = Object.values(g.state.entities).filter((e) => isProduction(e.type) && e.active !== false && !e.operatorId && !e._res && this.inArea(w, e));
    if (!c.length) return false;
    return this.tryJob(w, c, 'operate', (e) => `Menuju ${BUILDINGS[e.type].name}`);
  }

  // Penanda: pabrik yang buffernya penuh (dipakai di problem system)
  static bufferFull(e) { return Object.values(e.outBuf || {}).reduce((a, n) => a + n, 0) >= FACTORY_BUFFER_CAP; }
}
