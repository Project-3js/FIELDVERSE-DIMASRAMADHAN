import { WORLD_W, TOWN_X0 } from '../core/constants.js';
import { makeRng } from '../core/utils.js';
import { STALLS, TOWN_BUILDINGS, SPOTS, MARKET_HOURS, T } from '../data/town.js';
import { villagerLook } from '../data/characters.js';
import { VILLAGER_NAMES, VILLAGER_ROLES } from '../data/names.js';
import { ITEMS } from '../data/items.js';
import { CROPS } from '../data/crops.js';
import { phaseOf, PHASE_NAME } from '../core/clock.js';
import { cargoTake } from './cargo.js';

const WALK = 1.3;           // tile/detik (waktu game)
const PATH_BUDGET = 4;      // maksimal pencarian jalur NPC per tick (menjaga performa)
const MAX_REQUESTS = 3;
const REQUEST_LIFETIME = 12 * 60000;

const HOUSES = TOWN_BUILDINGS.filter((b) => b.kind === 'house');
const roleOf = (i) => (i === 3 || i === 11 ? 'pengusaha' : i % 4 === 1 ? 'pekerja' : i % 3 === 0 ? 'pembeli' : 'warga');

// Warga desa: punya rumah, peran, jadwal harian, aktivitas nyata, permintaan barang, dan dialog.
export class VillagerSystem {
  constructor(game, count = 22) {
    this.game = game; this.rng = makeRng(9173); this.budget = 0;
    this.roadTiles = [];
    for (let z = 0; z < 36; z++) for (let x = TOWN_X0; x < WORLD_W; x++) { const t = game.world.townTile(x, z); if (t === T.ROAD || t === T.PATH) this.roadTiles.push([x, z]); }
    this.setCount(count);
  }

  setCount(count) {
    const list = [];
    STALLS.forEach((s, i) => list.push(this.make(`m${i}`, s.merchant, 'pedagang', HOUSES[(i * 3) % HOUSES.length], 900 + i, s)));
    for (let i = 0; i < count; i++) {
      const name = VILLAGER_NAMES[i % VILLAGER_NAMES.length] + (i >= VILLAGER_NAMES.length ? ` ${Math.floor(i / VILLAGER_NAMES.length) + 1}` : '');
      list.push(this.make(`v${i}`, name, roleOf(i), HOUSES[i % HOUSES.length], i + 11));
    }
    this.list = list;
    const h = this.game.clock().hour;
    for (const v of list) this.place(v, h); // langsung di posisi kegiatan saat ini (tidak berjalan dari rumah semua)
  }

  make(id, name, role, home, seed, stall = null) {
    return {
      id, name, role, home, stall, look: villagerLook(seed, role, stall?.color),
      x: home.door[0], z: home.door[1], dir: 0, state: 'idle', act: 'idle', timer: 0, path: [], hidden: false, goal: null, talkWith: null, wave: 0,
    };
  }

  get(id) { return this.list.find((v) => v.id === id); }
  get requests() { return this.game.state.requests; }
  requestOf(id) { return this.requests.list.find((r) => r.npc === id); }

  // ---------- Jadwal ----------
  jitter(p, r = 0.6) { return [p[0] + (this.rng() - 0.5) * r, p[1] + (this.rng() - 0.5) * r]; }

  decide(v, h) {
    const r = this.rng(); const ph = phaseOf(h);
    const door = [v.home.door[0], v.home.door[1]];
    const home = { act: 'home', at: door, dur: 20000, hidden: true };
    if (v.role === 'pedagang') {
      const open = v.stall.hall ? h >= 5.5 && h < 22 : h >= MARKET_HOURS[0] - 0.5 && h < MARKET_HOURS[1];
      if (!open) return home;
      const spot = v.stall.hall ? SPOTS.hallMerchant : [v.stall.rect[0] + 1, 9.4];
      return { act: 'sell', at: spot, dur: 45000, face: v.stall.hall ? 0 : 0 };
    }
    if (h >= 21.5 || h < 5) return home;
    if (h >= 19) return v.hidden ? home : (r < 0.6 ? { act: 'door', at: this.jitter([door[0], door[1] + (v.home.face === 0 ? 0.3 : -0.3)]), dur: 8000 } : home);
    if (h < 7) return r < 0.7 ? { act: 'door', at: this.jitter(door), dur: 12000 } : this.stroll();
    const day = this.game.clock().day;
    if (ph === 'pagi' && v.role === 'pekerja' && v.workedDay !== day) { v.workedDay = day; return { act: 'work', at: SPOTS.work[Math.floor(this.rng() * SPOTS.work.length)], dur: 90000, hidden: true }; }
    if (ph === 'pagi') return r < 0.35 ? this.shop() : r < 0.7 ? this.stroll() : { act: 'door', at: this.jitter(door), dur: 10000 };
    if (ph === 'siang') {
      const shopP = v.role === 'pembeli' || v.role === 'pengusaha' ? 0.85 : 0.6;
      return r < shopP ? this.shop() : r < shopP + 0.2 ? this.parkAct() : this.stroll();
    }
    return r < 0.6 ? this.parkAct() : r < 0.85 ? this.stroll() : { act: 'door', at: this.jitter(door), dur: 10000 };
  }

  shop() {
    const i = Math.floor(this.rng() * SPOTS.marketBuyer.length);
    return { act: 'shop', at: this.jitter(SPOTS.marketBuyer[i], 0.9), dur: 6000 + this.rng() * 8000, face: Math.PI };
  }
  stroll() {
    const t = this.roadTiles[Math.floor(this.rng() * this.roadTiles.length)];
    return { act: 'stroll', at: [t[0] + 0.5, t[1] + 0.5], dur: 2500 + this.rng() * 3500 };
  }
  parkAct() {
    if (this.rng() < 0.35) {
      const used = new Set(this.list.filter((n) => n.act === 'sit' || n.goal?.act === 'sit').map((n) => n.goal?.bench));
      const free = SPOTS.parkBench.map((b, i) => i).filter((i) => !used.has(i));
      if (free.length) { const i = free[Math.floor(this.rng() * free.length)]; return { act: 'sit', at: SPOTS.parkBench[i], bench: i, dur: 25000 + this.rng() * 15000, face: SPOTS.parkBench[i][1] < 8 ? 0 : Math.PI }; }
    }
    const spots = this.rng() < 0.75 ? SPOTS.parkGather : SPOTS.smallPark;
    return { act: 'gather', at: this.jitter(spots[Math.floor(this.rng() * spots.length)], 1.2), dur: 25000 + this.rng() * 20000 };
  }

  // Penempatan awal langsung di lokasi kegiatan
  place(v, h) {
    const goal = this.decide(v, h);
    v.goal = goal; v.x = goal.at[0]; v.z = goal.at[1]; v.state = 'act'; v.act = goal.act;
    v.hidden = !!goal.hidden; v.timer = goal.dur * (0.3 + this.rng() * 0.7);
    if (goal.face !== undefined) v.dir = goal.face;
  }

  start(v) {
    const goal = this.decide(v, this.game.clock().hour);
    v.goal = goal;
    // Keluar rumah: muncul di pintu
    if (v.hidden && !goal.hidden) { v.hidden = false; if (v.act !== 'work') { v.x = v.home.door[0]; v.z = v.home.door[1]; } }
    if (goal.hidden && v.hidden) { v.state = 'act'; v.act = goal.act; v.timer = goal.dur; return; }
    const path = this.game.world.route(v.x, v.z, goal.at[0], goal.at[1], 'walk');
    if (!path) { v.state = 'act'; v.act = 'idle'; v.timer = 3000; return; }
    v.path = path; v.state = 'move'; v.act = 'walk'; v.talkWith = null;
  }

  arrive(v) {
    const g = v.goal; v.state = 'act'; v.act = g.act; v.timer = g.dur;
    v.x = g.at[0]; v.z = g.at[1];
    if (g.face !== undefined) v.dir = g.face;
    if (g.hidden) v.hidden = true;
  }

  // Pasangkan warga yang berkumpul di taman agar saling mengobrol
  pairTalkers() {
    const gather = this.list.filter((v) => v.state === 'act' && v.act === 'gather' && !v.hidden);
    for (const a of gather) {
      if (a.talkWith) { const b = this.get(a.talkWith); if (b && b.act === 'gather' && Math.hypot(a.x - b.x, a.z - b.z) < 2.4) continue; a.talkWith = null; }
      let best = null, bd = 2.4;
      for (const b of gather) { if (b === a || (b.talkWith && b.talkWith !== a.id)) continue; const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < bd) { bd = d; best = b; } }
      if (best) { a.talkWith = best.id; best.talkWith = a.id; a.dir = Math.atan2(best.x - a.x, best.z - a.z); best.dir = Math.atan2(a.x - best.x, a.z - best.z); }
    }
  }

  update(dt) {
    this.budget = PATH_BUDGET;
    for (const v of this.list) {
      if (v.state === 'move') {
        let rem = dt / 1000 * WALK;
        while (rem > 0 && v.path.length) {
          const n = v.path[0]; const dx = n.x + 0.5 - v.x, dz = n.z + 0.5 - v.z, d = Math.hypot(dx, dz);
          if (d > 1e-3) v.dir = Math.atan2(dx, dz);
          if (rem >= d) { v.x = n.x + 0.5; v.z = n.z + 0.5; v.path.shift(); rem -= d; }
          else { v.x += dx / d * rem; v.z += dz / d * rem; rem = 0; }
        }
        if (!v.path.length) {
          const gx = v.goal.at[0] - v.x, gz = v.goal.at[1] - v.z;
          if (Math.hypot(gx, gz) > 0.05) { const st = Math.min(Math.hypot(gx, gz), dt / 1000 * WALK); v.x += gx / Math.hypot(gx, gz) * st; v.z += gz / Math.hypot(gx, gz) * st; v.dir = Math.atan2(gx, gz); }
          else this.arrive(v);
        }
      } else {
        v.timer -= dt;
        if (v.timer <= 0 && this.budget > 0) { this.budget--; this.start(v); }
      }
    }
    this.pairTalkers();
    this.updateRequests(dt);
  }

  activityLabel(v) {
    if (v.hidden) return v.act === 'work' ? 'Sedang bekerja di luar desa' : 'Di dalam rumah';
    if (v.state === 'move') {
      const a = v.goal?.act;
      return a === 'shop' ? 'Berjalan ke pasar' : a === 'home' || a === 'door' ? 'Pulang ke rumah' : a === 'work' ? 'Berangkat kerja' : a === 'gather' || a === 'sit' ? 'Menuju taman' : 'Jalan-jalan';
    }
    switch (v.act) {
      case 'sell': return `Berjualan di ${v.stall.name}`;
      case 'shop': return 'Berbelanja di pasar';
      case 'gather': return v.talkWith ? `Mengobrol dengan ${this.get(v.talkWith)?.name}` : 'Bersantai di taman';
      case 'sit': return 'Duduk di bangku taman';
      case 'door': return 'Berdiri di depan rumah';
      case 'stroll': return 'Jalan-jalan';
      default: return 'Bersantai';
    }
  }

  // ---------- Permintaan barang ----------
  requestPool() {
    const g = this.game;
    return Object.keys(ITEMS).filter((id) => ITEMS[id].category !== 'supply' && g.isItemAvailable(id));
  }

  generateRequest() {
    const g = this.game; const R = this.requests;
    const pool = this.requestPool(); if (!pool.length) return null;
    const cand = this.list.filter((v) => v.role !== 'pedagang' && !this.requestOf(v.id));
    if (!cand.length) return null;
    const npc = cand[Math.floor(this.rng() * cand.length)];
    const item = pool[Math.floor(this.rng() * pool.length)];
    const isCrop = !!CROPS[item];
    const qty = isCrop ? 5 + Math.floor(this.rng() * 8) : 1 + Math.floor(this.rng() * 3);
    const reward = Math.round(qty * ITEMS[item].price * (1.3 + this.rng() * 0.2));
    const req = { id: R.nextId++, npc: npc.id, item, qty, reward, xp: Math.max(5, Math.round(reward / 10)), expiresAt: g.state.simTime + REQUEST_LIFETIME };
    R.list.push(req);
    g.events.emit('request', req);
    return req;
  }

  updateRequests(dt) {
    const R = this.requests; const now = this.game.state.simTime;
    R.list = R.list.filter((r) => r.expiresAt > now && this.get(r.npc));
    R.next -= dt;
    if (R.next <= 0) { R.next = 75000; if (R.list.length < MAX_REQUESTS) this.generateRequest(); }
  }

  isNear(npc, reach = 2.6) { const m = this.game.state.manager; return !npc.hidden && Math.hypot(npc.x - m.x, npc.z - m.z) <= reach; }

  // Menyerahkan barang: dari bawaan Manajer/kendaraan dulu, lalu dari gudang
  fulfill(reqId) {
    const g = this.game; const R = this.requests;
    const req = R.list.find((r) => r.id === reqId); if (!req) return { ok: false, msg: 'Permintaan sudah tidak berlaku' };
    const npc = this.get(req.npc);
    if (!npc || !this.isNear(npc)) return { ok: false, msg: `Datangi ${npc?.name || 'warga'} terlebih dahulu` };
    const containers = g.manager.containers();
    const carried = containers.reduce((a, c) => a + (c[req.item] || 0), 0);
    const total = carried + g.inventory.count(req.item);
    if (total < req.qty) return { ok: false, msg: `Butuh ${req.qty} ${ITEMS[req.item].name}, kamu punya ${total} (bawaan + gudang)` };
    let left = req.qty;
    for (const c of containers) left -= cargoTake(c, req.item, left);
    if (left > 0) g.inventory.remove(req.item, left);
    R.list = R.list.filter((r) => r !== req);
    g.economy.earn(req.reward, 'requests');
    g.progression.addXp(req.xp);
    g.state.stats.requestsDone = (g.state.stats.requestsDone || 0) + 1;
    g.state.contracts.reputation = Math.min(15, g.state.contracts.reputation + 1);
    g.events.emit('requestDone', { req, npc });
    return { ok: true, reward: req.reward, npc };
  }

  // Pengusaha menawarkan kontrak (sekali per hari per orang)
  offerContract(npcId) {
    const g = this.game; const npc = this.get(npcId);
    if (!npc || npc.role !== 'pengusaha') return { ok: false, msg: 'Warga ini tidak menawarkan kontrak' };
    const day = g.clock().day; const cd = this.requests.contractCd;
    if (cd[npcId] === day) return { ok: false, msg: `${npc.name} sudah memberi kontrak hari ini` };
    if (g.state.contracts.active.length >= g.contracts.maxActive()) return { ok: false, msg: 'Kontrak aktif sudah maksimal' };
    const o = g.contracts.generate(); if (!o) return { ok: false, msg: 'Belum ada barang yang bisa dikontrakkan' };
    o.client = `${npc.name} (warga desa)`; o.reward = Math.round(o.reward * 1.1);
    g.state.contracts.offers.push(o);
    const r = g.contracts.accept(o.id);
    if (r.ok) cd[npcId] = day;
    return r.ok ? { ok: true, contract: o } : r;
  }

  // Isi dialog warga
  dialog(npcId) {
    const g = this.game; const v = this.get(npcId); if (!v) return null;
    const c = g.clock(); const greet = { pagi: 'Selamat pagi', siang: 'Selamat siang', sore: 'Selamat sore', malam: 'Selamat malam' }[c.phase];
    const lines = []; const options = [];
    const req = this.requestOf(v.id);
    if (v.role === 'pedagang') {
      lines.push(`${greet}, Pak Manajer! Saya ${v.name} dari ${v.stall.name}.`);
      lines.push(v.stall.items === '*' ? 'Grosir kami membeli semua hasil pertanian dan produk olahan, 24 jam.' : `Kios saya membeli ${v.stall.items.map((id) => ITEMS[id].name).join(', ')} dengan bonus +5%.`);
      if (g.market.isPeak()) lines.push('Siang begini pasar sedang ramai, semua harga kios naik 5%!');
      options.push({ label: 'Buka kios', act: 'openStall', a: v.stall.id });
    } else {
      lines.push(`${greet}! Saya ${v.name}, ${VILLAGER_ROLES[v.role].toLowerCase()} di Desa Fieldverse.`);
      if (req) {
        lines.push(`Saya sedang butuh ${req.qty} ${ITEMS[req.item].icon} ${ITEMS[req.item].name}. Kalau ada, saya bayar F$ ${req.reward.toLocaleString('id-ID')}.`);
        options.push({ label: `Serahkan ${req.qty} ${ITEMS[req.item].name}`, act: 'fulfill', a: req.id, primary: true });
      } else lines.push(this.tip());
      if (v.role === 'pengusaha') {
        const done = this.requests.contractCd[v.id] === c.day;
        lines.push(done ? 'Kontrak hari ini sudah saya berikan. Besok mampir lagi ya.' : 'Restoran saya butuh pasokan rutin. Mau kontrak pengiriman?');
        if (!done) options.push({ label: 'Terima kontrak', act: 'npcContract', a: v.id });
      }
    }
    options.push({ label: 'Info pasar', act: 'npcTip', a: v.id });
    return { name: v.name, role: VILLAGER_ROLES[v.role], phase: PHASE_NAME[c.phase], lines, options, request: req };
  }

  tip() {
    const g = this.game; const m = g.market; const tips = [];
    const best = m.bestCrops()[0]; if (best) tips.push(`Kata orang, ${CROPS[best.id].name} paling untung ditanam sekarang (±F$ ${Math.round(best.profit)}/menit per lahan).`);
    const avail = this.requestPool();
    const hi = avail.slice().sort((a, b) => m.demand(b) - m.demand(a))[0];
    if (hi) tips.push(`Di pasar, ${ITEMS[hi].name} sedang ${m.demandLabel(hi) === 'Tinggi' ? 'banyak dicari' : 'cukup diminati'} (F$ ${m.price(hi)}).`);
    if (g.state.market.trend) tips.push(`Lagi tren: ${ITEMS[g.state.market.trend.item].name}! Harganya naik 30%.`);
    tips.push('Pasar paling ramai siang hari (11:00–15:00): harga kios naik 5%.');
    tips.push('Menjual langsung di kios pasar lebih untung daripada lewat pengepul.');
    return tips[Math.floor(this.rng() * tips.length)];
  }
}
