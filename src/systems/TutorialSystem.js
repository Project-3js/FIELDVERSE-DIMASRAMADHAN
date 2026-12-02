import { TUTORIAL } from '../data/tutorial.js';
import { ITEMS } from '../data/items.js';
import { CROPS } from '../data/crops.js';
import { BUILDINGS, isStorage } from '../data/buildings.js';
import { REGIONS } from '../data/regions.js';
import { RESEARCH } from '../data/research.js';
import { footprint } from './GridSystem.js';
import { STALLS } from '../data/town.js';

export function createTutorial(active = true) {
  return { v: 1, active, mission: 0, done: {}, counters: {}, flags: {}, completed: false, skipped: false, hidden: false, startDist: null };
}

// Tutorial interaktif: membaca kejadian nyata di game (event & aksi UI) untuk mencentang checklist,
// menentukan langkah berikutnya, target highlight, dan rekomendasi setelah tutorial selesai.
export class TutorialSystem {
  constructor(game) {
    this.game = game;
    if (!game.state.tutorial) game.state.tutorial = createTutorial(false);
    this.cd = 0;
    const ev = game.events; const inc = (k, n = 1) => { if (this.t.active) { this.t.counters[k] = (this.t.counters[k] || 0) + n; this.dirty = true; } };
    ev.on('built', ({ type }) => { if (type === 'field') inc('fields'); });
    ev.on('planted', ({ crop }) => { inc('planted'); if (crop === 'carrot') inc('carrot'); });
    ev.on('watered', () => inc('watered'));
    ev.on('contractAccepted', () => inc('contractAccepted'));
    ev.on('harvested', ({ qty, item }) => { inc('harvest'); this.lastHarvest = { qty, item }; });
    ev.on('sold', ({ total }) => { inc('sold'); this.lastSale = (this.lastSale || 0) + total; });
    ev.on('cropReady', () => { if (this.t.active && this.current()?.step.id === 'wait') this.emitPop('🌾 Tanamanmu sudah siap dipanen! Dekati lahan bertanda ✓ lalu panen.'); });
  }

  get t() { return this.game.state.tutorial; }
  get active() { return this.t.active && !this.t.completed; }

  // Kejadian dari UI/kamera/input (aksi pemain yang sungguhan)
  notify(key, data) {
    const t = this.t; if (!t.active) return;
    const f = t.flags;
    switch (key) {
      case 'panel': if (data === 'build') f.openBuild = true; if (data === 'plant') f.openPlant = true; if (data === 'market') f.openMarket = true; if (data === 'inventory') f.openInventory = true; if (data === 'efficiency') f.openEfficiency = true; if (data === 'research') f.openResearch = true; if (data === 'expansion') f.openExpansion = true; if (data === 'production') f.openProduction = true; if (data === 'workers') f.openWorkers = true; if (data === 'goals') f.openGoals = true; if (data === 'storage') t.counters.storageOpen = (t.counters.storageOpen || 0) + 1; break;
      case 'mode': if (data.kind === 'build') { f.openBuild = true; if (data.type === 'field') f.pickField = true; } if (data.kind === 'plant' && data.crop === 'carrot') { f.openPlant = true; f.pickCarrot = true; } break;
      case 'cancelBuild': f.cancelBuild = true; break;
      case 'rotate': f.rotate = true; break;
      case 'camera': if (data === 'pan') f.camPan = true; if (data === 'zoom') f.camZoom = true; break;
      case 'select': if (data?.type === 'field' && data.crop) f.inspectCrop = true; break;
      case 'plan': f.setPlan = true; break;
      case 'workerTask': f.setWorkerTask = true; break;
      case 'ack': f[data] = true; break;
    }
    this.evaluate();
  }

  start() { Object.assign(this.game.state.tutorial, createTutorial(true)); this.evaluate(); this.game.events.emit('tutorialMission', { index: 0, mission: TUTORIAL[0] }); }
  skip() { const t = this.t; t.active = false; t.skipped = true; this.game.events.emit('tutorialEnd', { skipped: true }); }
  replay() { this.start(); }
  setHidden(v) { this.t.hidden = v; }

  current() {
    const t = this.t; if (!this.active) return null;
    const mission = TUTORIAL[t.mission]; if (!mission) return null;
    const step = mission.steps.find((s) => !t.done[s.id]) || null;
    return { mission, step, index: t.mission };
  }

  emitPop(text, kind = 'info') { this.game.events.emit('tutorialPop', { text, kind }); }

  // Cek semua langkah misi aktif; langkah yang sudah dikerjakan duluan ikut dicentang
  evaluate() {
    const t = this.t; const g = this.game; if (!this.active) return;
    if (t.startDist == null) t.startDist = g.state.stats.managerDistance || 0;
    t.counters.walk = (g.state.stats.managerDistance || 0) - t.startDist;
    const mission = TUTORIAL[t.mission]; if (!mission) return;
    for (const s of mission.steps) {
      if (t.done[s.id]) continue;
      let ok = false; try { ok = s.check(g, t); } catch (e) { console.error('[Tutorial]', s.id, e); }
      if (ok) {
        t.done[s.id] = true;
        g.events.emit('tutorialStep', { mission, step: s });
        const msg = s.id === 'harvest' && this.lastHarvest ? `Panen berhasil! +${this.lastHarvest.qty} ${ITEMS[this.lastHarvest.item].name} masuk gudang. Sekarang jual hasil panenmu di Pasar.`
          : s.id === 'sell' ? `Terjual! +F$ ${Math.round(this.lastSale || 0).toLocaleString('id-ID')}. Uang dipakai untuk membangun, bibit, riset, dan pekerja.` : s.done;
        if (msg) this.emitPop(`✓ ${msg}`, 'good');
      }
    }
    if (mission.steps.every((s) => t.done[s.id])) {
      if (mission.reward) g.economy.earn(mission.reward, 'bonus');
      g.progression.addXp(20 + t.mission * 10);
      g.events.emit('tutorialMissionDone', { index: t.mission, mission });
      t.mission++;
      if (t.mission >= TUTORIAL.length) { t.completed = true; t.active = false; g.events.emit('tutorialEnd', { skipped: false }); }
      else { g.events.emit('tutorialMission', { index: t.mission, mission: TUTORIAL[t.mission] }); this.evaluate(); }
    }
  }

  update(dt) { this.cd -= dt; if (this.cd > 0 && !this.dirty) return; this.cd = 500; this.dirty = false; this.evaluate(); }
  // dipanggil UI setiap frame agar centang langsung muncul setelah aksi pemain
  flush() { if (this.dirty) { this.dirty = false; this.evaluate(); } }

  progress() {
    const c = this.current(); if (!c) return null;
    const done = c.mission.steps.filter((s) => this.t.done[s.id]).length;
    return { ...c, done, total: c.mission.steps.length };
  }

  // Titik dunia (tile float) untuk penanda 3D sesuai langkah aktif
  worldTargets(kind) {
    const g = this.game; const ents = Object.values(g.state.entities); const m = g.state.manager;
    const center = (e) => { const f = footprint(e.type, e.rot); return { x: e.x + f.w / 2, z: e.z + f.h / 2 }; };
    const near = (list) => list.map(center).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z)).slice(0, 3);
    switch (kind) {
      case 'manager': return [{ x: m.x, z: m.z, label: 'Kamu' }];
      case 'emptyFields': return near(ents.filter((e) => e.type === 'field' && !e.crop)).map((p) => ({ ...p, label: 'Lahan kosong' }));
      case 'growing': return near(ents.filter((e) => e.type === 'field' && e.crop && !g.crops.isReady(e))).map((p) => ({ ...p, label: 'Sedang tumbuh' }));
      case 'unwatered': return near(ents.filter((e) => e.type === 'field' && e.crop && !g.crops.isReady(e) && !e.irrigated && !(e.wateredUntil > g.state.simTime))).map((p) => ({ ...p, label: 'Siram di sini' }));
      case 'ready': return near(ents.filter((e) => e.type === 'field' && g.crops.isReady(e))).map((p) => ({ ...p, label: 'Siap panen' }));
      case 'fields': return near(ents.filter((e) => e.type === 'field')).slice(0, 2).map((p) => ({ ...p, label: 'Pilih lahan' }));
      case 'warehouse': return near(ents.filter((e) => isStorage(e.type))).slice(0, 1).map((p) => ({ ...p, label: 'Gudang' }));
      case 'workers': return g.state.workers.slice(0, 2).map((w) => ({ x: w.x, z: w.z, label: w.name }));
      case 'market': return STALLS.filter((st) => !st.hall).slice(0, 2).map((st) => ({ x: st.front[0], z: st.front[1], label: st.name.split(' ')[1] })).concat([{ x: 41.5, z: 8.6, label: 'Grosir' }]);
      case 'sprinklers': return near(ents.filter((e) => e.type === 'sprinkler')).map((p) => ({ ...p, label: 'Sprinkler' }));
      case 'buildArea': { // tanah kosong di dekat lahan awal
        for (const [x, z] of [[13, 19], [16, 19], [19, 19], [13, 21], [16, 21], [19, 16]]) if (g.grid.canPlace('field', x, z, 0).ok) return [{ x: x + 1, z: z + 1, label: 'Tanah kosong' }];
        return [];
      }
    }
    return [];
  }

  // ---------- Panduan berkelanjutan (setelah tutorial) ----------
  // Satu rekomendasi utama berdasarkan kondisi pertanian saat ini
  recommend() {
    const g = this.game; const s = g.state; const ents = Object.values(s.entities);
    const cap = g.inventory.capacity(), used = g.inventory.used();
    if (cap && used / cap >= 0.9) return { icon: '📦', text: 'Gudang hampir penuh. Jual hasil panen atau bangun gudang baru.', act: 'panel', a: 'market', label: 'Buka Pasar' };
    const top = g.problems.list.find((p) => p.sev >= 3);
    if (top) return { icon: '⚠️', text: `${top.title}. ${top.fix}`, act: 'toggleAlerts', label: 'Lihat masalah' };
    const ready = g.fieldsReady(); const farmers = s.workers.filter((w) => w.task === 'farm').length;
    if (ready >= 2 && !farmers) return { icon: '🧺', text: `${ready} lahan siap panen. Panen sekarang agar bisa ditanami lagi.`, act: 'tool', a: 'harvest', label: 'Alat Panen' };
    const empty = ents.filter((e) => e.type === 'field' && !e.crop && !(farmers && e.plannedCrop)).length;
    if (empty >= 1) return { icon: '🌱', text: `${empty} lahan kosong. Tanam lebih banyak untuk meningkatkan produksi.`, act: 'tool', a: 'plant', label: 'Tanam' };
    const req = s.requests.list[0];
    if (req) { const v = g.villagers.get(req.npc); return { icon: '❗', text: `${v?.name || 'Warga'} butuh ${req.qty} ${ITEMS[req.item].name} (hadiah F$ ${req.reward.toLocaleString('id-ID')}).`, act: 'panel', a: 'village', label: 'Lihat' }; }
    const fmt = (n) => `F$ ${Math.round(n).toLocaleString('id-ID')}`;
    const afford = (type, where) => { const c = g.buildCost(type); const name = BUILDINGS[type].name;
      return g.economy.canAfford(c) ? { icon: '🏗️', text: `Uangmu sudah cukup untuk ${name} (${fmt(c)}). Buka 🏗️ Bangun → ${where} → ${name}.`, act: 'tool', a: 'build', label: 'Bangun' }
        : { icon: '💰', text: `Kamu butuh ${fmt(c - s.money)} lagi untuk ${name}. Jual hasil panen di kios Pasar Desa.`, act: 'panel', a: 'market', label: 'Pasar' }; };
    if (s.level >= 3 && !g.countType('research_lab')) return afford('research_lab', 'Infrastruktur');
    if (s.level >= 4 && !g.countType('worker_house')) return afford('worker_house', 'Infrastruktur');
    if (g.countType('worker_house') && s.workers.length < g.workers.housing()) return g.economy.canAfford(300) ? { icon: '👷', text: 'Masih ada tempat tinggal kosong. Buka 👷 Pekerja → Rekrut pekerja.', act: 'panel', a: 'workers', label: 'Rekrut' } : { icon: '💰', text: `Kumpulkan ${fmt(300 - s.money)} lagi untuk merekrut pekerja.`, act: 'panel', a: 'market', label: 'Pasar' };
    if (g.research.labs() && !s.currentResearch) {
      const avail = Object.keys(RESEARCH).find((id) => g.research.check(id).ok);
      if (avail) return { icon: '🔬', text: `Riset "${RESEARCH[avail].name}" sudah bisa dimulai di 🔬 Riset: ${RESEARCH[avail].desc}`, act: 'panel', a: 'research', label: 'Riset' };
    }
    const region = REGIONS.findIndex((r, i) => g.expansion.check(i).ok);
    if (region >= 0) return { icon: '🗺️', text: `Uangmu cukup untuk membuka wilayah baru: ${REGIONS[region].name}.`, act: 'panel', a: 'expansion', label: 'Wilayah' };
    if (g.research.has('auto_planter') && !g.countType('auto_planter')) return { icon: '🤖', text: 'Produksi bisa ditingkatkan dengan Penanam Otomatis: 🏗️ Bangun → Mesin → taruh di tengah kelompok lahan.', act: 'tool', a: 'build', label: 'Bangun' };
    if (s.workers.length && !s.vehicles.length && s.level >= 5) return { icon: '🛻', text: 'Beli Truk Pikap untuk membawa 60 unit sekaligus ke Pasar Desa.', act: 'panel', a: 'vehicles', label: 'Kendaraan' };
    const goal = g.progression.currentGoal();
    if (goal) return { icon: '🎯', text: `${goal.title}: ${goal.why}`, act: 'panel', a: 'goals', label: 'Misi' };
    return { icon: '🏆', text: 'Pertanianmu berjalan lancar. Kembangkan rantai produksi Keju dan Roti untuk keuntungan terbesar.', act: 'panel', a: 'efficiency', label: 'Efisiensi' };
  }
}
export { TUTORIAL, CROPS, BUILDINGS };
