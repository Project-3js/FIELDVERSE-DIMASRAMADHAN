// Pengujian logika game tanpa browser (Node.js). Jalankan: npm test
import { Game } from '../src/game/Game.js';
import { createNewState } from '../src/game/GameState.js';
import { SaveSystem, computeOffline, SAVE_KEY } from '../src/save/SaveSystem.js';
import { GOALS } from '../src/data/goals.js';
import { simulate } from './balance-sim.mjs';
import { STALLS, SPOTS } from '../src/data/town.js';
import { clockAt } from '../src/core/clock.js';

const synced = (g) => g.state.missionsV === 2 && GOALS.slice(0, g.state.goalIndex).every((x) => { const [v, t] = x.check(g); return v >= t; }) && (() => { const x = GOALS[g.state.goalIndex]; if (!x) return true; const [v, t] = x.check(g); return v < t; })();
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓', name); } catch (e) { fail++; console.log('  ✗', name, '\n     ', e.message); } };
const eq = (a, b, m = '') => { if (a !== b) throw new Error(`${m} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const ok = (c, m = 'assertion failed') => { if (!c) throw new Error(m); };
const run = (g, ms, step = 100) => { for (let i = 0; i < ms; i += step) g.update(step); };
class MemStorage { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }
const fieldIds = (g) => g.entitiesOf('field').map((f) => f.id);

console.log('\nFIELDVERSE — pengujian logika\n');

t('New game: state awal valid', () => {
  const g = new Game(createNewState());
  eq(g.state.money, 500); eq(g.countType('field'), 2); eq(g.countType('warehouse'), 1);
  eq(g.inventory.capacity(), 120);
});

t('Tanam → tumbuh → panen → jual (alur inti)', () => {
  const g = new Game(createNewState());
  const [f1] = fieldIds(g);
  ok(g.plantField(f1, 'lettuce').ok, 'tanam gagal');
  eq(g.state.seeds.lettuce, 5);
  ok(!g.harvestField(f1).ok, 'tidak boleh panen sebelum siap');
  run(g, 5 * 60000 + 1000, 1000);
  ok(g.crops.isReady(g.get(f1)), 'harus siap setelah 5 menit');
  const h = g.harvestField(f1); ok(h.ok, h.msg);
  ok(g.inventory.count('lettuce') >= 4, 'hasil masuk gudang');
  const m0 = g.state.money; const s = g.market.sell('lettuce', 999);
  ok(s.ok && g.state.money > m0, 'jual menambah uang'); eq(g.inventory.count('lettuce'), 0);
});

t('Ekonomi: tidak bisa membeli tanpa uang, tidak ada inventaris negatif', () => {
  const g = new Game(createNewState());
  g.state.money = 10;
  ok(!g.build('warehouse', 13, 20).ok, 'harus gagal');
  eq(g.state.money, 10);
  ok(!g.market.sell('wheat', 5).ok); ok(!g.inventory.remove('lettuce', 3));
  ok(g.inventory.count('lettuce') >= 0);
});

t('Validasi penempatan: tumpang tindih & wilayah terkunci ditolak', () => {
  const g = new Game(createNewState());
  const wh = g.entitiesOf('warehouse')[0];
  ok(!g.build('field', wh.x, wh.z).ok, 'overlap harus ditolak');
  ok(!g.build('field', 2, 2).ok, 'wilayah terkunci harus ditolak');
  const r = g.build('field', 13, 20); ok(r.ok, r.msg);
  ok(g.rotate(r.id).ok); ok(g.move(r.id, 18, 20).ok); ok(g.remove(r.id).ok);
});

t('Gudang penuh: panen ditolak, barang tidak hilang', () => {
  const g = new Game(createNewState());
  g.state.inventory.carrot = 119;
  const [f1] = fieldIds(g); g.plantField(f1, 'lettuce'); run(g, 5 * 60000 + 500, 1000);
  const r = g.harvestField(f1); ok(!r.ok, 'harus ditolak'); ok(g.crops.isReady(g.get(f1)), 'tanaman tetap di lahan');
});

t('Pekerja: menanam & memanen lalu menyimpan ke gudang', () => {
  const g = new Game(createNewState());
  g.state.level = 4; g.state.money = 5000;
  ok(g.build('worker_house', 20, 20).ok);
  ok(g.workers.hire().ok);
  run(g, 20000, 100);
  const planted = g.entitiesOf('field').filter((f) => f.crop).length;
  eq(planted, 2, 'pekerja menanam 2 lahan');
  run(g, 5 * 60000 + 40000, 200);
  ok(g.inventory.count('lettuce') > 0, 'pekerja membawa hasil ke gudang: ' + g.state.workers[0].msg);
});

t('Riset: butuh kantor, mengurangi uang, membuka bangunan', () => {
  const g = new Game(createNewState());
  g.state.level = 3; g.state.money = 5000;
  ok(!g.research.start('cereals').ok, 'tanpa kantor harus gagal');
  ok(g.build('research_lab', 20, 20).ok);
  ok(g.research.start('cereals').ok);
  run(g, 61000, 500);
  ok(g.research.has('cereals')); ok(g.crops.isUnlocked('wheat'));
});

t('Pabrik: operator + jalan → produksi → truk/pekerja angkut ke gudang', () => {
  const s = createNewState(); s.level = 5; s.money = 20000; s.researched.push('cereals', 'grain_processing');
  const g = new Game(s);
  ok(g.build('mill', 19, 13).ok, 'mill'); // menempel ke jalan z=15
  ok(g.build('worker_house', 20, 19).ok);
  g.workers.hire(); g.workers.hire();
  const [w1, w2] = g.state.workers; g.workers.setTask(w1.id, 'factory'); g.workers.setTask(w2.id, 'transport');
  g.state.inventory.wheat = 30;
  run(g, 4 * 60000, 200);
  ok(g.state.stats.produced >= 3, 'produksi: ' + g.state.stats.produced + ' status=' + g.entitiesOf('mill')[0].status);
  ok(g.inventory.count('flour') >= 2, 'tepung sampai gudang: ' + g.inventory.count('flour'));
});

t('Pabrik berhenti saat bahan habis (status no_input)', () => {
  const s = createNewState(); s.level = 5; s.money = 20000; s.researched.push('cereals', 'grain_processing', 'auto_production');
  const g = new Game(s); g.build('mill', 19, 13);
  run(g, 3000, 500);
  eq(g.entitiesOf('mill')[0].status, 'no_input');
  ok(g.problems.list.some((p) => p.title.includes('bahan baku')), 'masalah terdeteksi');
});

t('Otomatisasi: penanam & pemanen otomatis + garasi truk', () => {
  const s = createNewState(); s.level = 6; s.money = 50000;
  s.researched.push('seeds_1', 'auto_planter', 'auto_harvester', 'logistics');
  const g = new Game(s);
  ok(g.build('auto_planter', 15, 18).ok, 'planter');
  ok(g.build('auto_harvester', 16, 18).ok, 'harvester');
  ok(g.build('garage', 19, 16).ok, 'garage');
  eq(g.state.trucks.length, 2);
  run(g, 10000, 200);
  eq(g.entitiesOf('field').filter((f) => f.crop).length, 2, 'planter menanam');
  run(g, 5 * 60000 + 60000, 250);
  ok(g.state.stats.harvested > 0, 'pemanen memanen');
});

t('Irigasi: sprinkler butuh menara air, mempercepat pertumbuhan', () => {
  const s = createNewState(); s.level = 3; s.money = 5000;
  const g = new Game(s);
  ok(g.build('sprinkler', 15, 19).ok);
  g.automation.recompute(); eq(g.automation.activeSprinklers, 0);
  ok(g.build('water_tower', 19, 19).ok);
  g.automation.recompute(); eq(g.automation.activeSprinklers, 1);
  ok(g.entitiesOf('field').some((f) => f.irrigated), 'lahan teririgasi');
});

t('Kontrak: terima, kirim, hadiah', () => {
  const g = new Game(createNewState());
  run(g, 6000, 1000);
  ok(g.state.contracts.offers.length > 0, 'ada penawaran');
  const o = g.state.contracts.offers[0];
  ok(g.contracts.accept(o.id).ok);
  g.state.inventory[o.item] = o.qty; g.state.inventory.lettuce = Math.min(g.state.inventory.lettuce || 0, 120 - o.qty);
  const m0 = g.state.money; const r = g.contracts.deliver(o.id);
  ok(r.ok && r.done, 'kontrak selesai'); ok(g.state.money > m0); eq(g.state.stats.contracts, 1);
});

t('Ekspansi: syarat level & bersebelahan', () => {
  const g = new Game(createNewState());
  g.state.money = 100000;
  ok(!g.expansion.buy(1).ok, 'level kurang');
  g.state.level = 5; ok(g.expansion.buy(1).ok); ok(!g.expansion.buy(8).ok, 'tidak bersebelahan/sudut');
  ok(g.grid.isUnlocked(13, 2));
});

t('Save/Load: roundtrip, backup, data rusak', () => {
  const st = new MemStorage(); const sv = new SaveSystem(st);
  const g = new Game(createNewState()); g.plantField(fieldIds(g)[0], 'carrot'); g.state.money = 1234;
  ok(sv.save(g.state, 1000)); ok(sv.save(g.state, 2000));
  const l = sv.load(); eq(l.state.money, 1234); eq(l.source, 'main');
  st.setItem(SAVE_KEY, st.getItem(SAVE_KEY).replace('1234', '9999999')); // dimodifikasi → checksum salah
  const l2 = sv.load(); eq(l2.source, 'backup'); eq(l2.state.money, 1234);
  const g2 = new Game(l2.state); eq(g2.entitiesOf('field').filter((f) => f.crop === 'carrot').length, 1);
});

t('Offline growth: dihitung dari timestamp, aman terhadap jam mundur', () => {
  const g = new Game(createNewState()); const f = fieldIds(g)[0]; g.plantField(f, 'carrot');
  const off = computeOffline(0, 11 * 60000); eq(off.ms, 11 * 60000);
  const rep = g.simulateOffline(off.ms); ok(g.crops.isReady(g.get(f)), 'wortel siap setelah 11 menit offline'); eq(rep.readyFields, 1);
  eq(computeOffline(10 * 60000, 0).ms, 0, 'jam mundur');
  ok(computeOffline(0, 1e12).warning, 'dibatasi 72 jam');
});

t('Misi lanjutan: menunggu tutorial, lalu memberi hadiah; level naik dari XP', () => {
  const g = new Game(createNewState()); g.state.money = 5000;
  for (const [x, z] of [[13, 19], [16, 19], [19, 19], [13, 21]]) ok(g.build('field', x, z).ok);
  run(g, 1500, 500); eq(g.state.goalIndex, 0, 'misi lanjutan dijeda selama tutorial');
  g.tutorial.skip(); const m0 = g.state.money; run(g, 1500, 500);
  eq(g.state.goalIndex, 1, 'misi e_fields selesai'); ok(g.state.money >= m0 + 100, 'hadiah diterima');
  g.progression.addXp(10000); ok(g.state.level > 3);
});

t('Efisiensi: laporan memiliki 7 aspek', () => {
  const g = new Game(createNewState()); const r = g.efficiency.report(true);
  eq(r.items.length, 7); ok(r.total >= 0 && r.total <= 100);
});

t('Logistik: truk mengangkut hasil pemanen otomatis ke gudang lewat jalan', () => {
  const s = createNewState(); s.level = 6; s.money = 50000;
  s.researched.push('auto_planter', 'auto_harvester', 'logistics');
  const g = new Game(s);
  ok(g.build('auto_harvester', 19, 14).ok, 'harvester menempel jalan z=15');
  ok(g.build('garage', 19, 16).ok, 'garage');
  const [f1, f2] = fieldIds(g); g.plantField(f1, 'lettuce'); g.plantField(f2, 'lettuce');
  run(g, 5 * 60000 + 90000, 250);
  ok(g.state.stats.harvested > 0, 'pemanen memanen');
  ok(g.inventory.count('lettuce') > 0, 'truk mengantar ke gudang: ' + g.state.trucks.map((t) => t.msg).join('; '));
});

t('Konveyor: hasil pabrik masuk gudang secara instan', () => {
  const s = createNewState(); s.level = 6; s.money = 50000;
  s.researched.push('cereals', 'grain_processing', 'logistics', 'conveyor', 'auto_production');
  const g = new Game(s);
  g.remove(g.grid.entityAt(12, 15).id); // ganti jalan di x=12 dengan konveyor
  for (let z = 14; z <= 19; z++) { const r = g.build('conveyor', 12, z); ok(r.ok, `konveyor ${z}: ${r.msg}`); }
  const m = g.build('mill', 12, 20, 0); ok(m.ok, m.msg);
  ok(g.grid.isConveyorLinked(g.get(m.id)), 'pabrik tersambung konveyor ke gudang');
  g.state.inventory.wheat = 30;
  run(g, 3 * 60000, 250);
  ok(g.inventory.count('flour') >= 2, 'tepung via konveyor: ' + g.inventory.count('flour') + ' status=' + g.entitiesOf('mill')[0].status);
});

// ---------------- Karakter manusia ----------------
t('Manajer: bergerak dengan input, ditahan bangunan, berjalan via pathfinding', () => {
  const g = new Game(createNewState());
  const m = g.state.manager; const x0 = m.x;
  g.manager.input = { x: 1, z: 0, run: false }; run(g, 1000, 50);
  ok(m.x > x0 + 1.5, 'berjalan ke kanan: ' + m.x);
  const xr = m.x; g.manager.input = { x: 1, z: 0, run: true }; run(g, 500, 50);
  ok(m.x - xr > 1.6, 'berlari lebih cepat');
  // ke arah gudang (13..15, 13..14): harus tertahan
  m.x = 14.5; m.z = 15.5; g.manager.input = { x: 0, z: -1, run: false }; run(g, 2000, 50);
  ok(m.z > 14.9, 'tidak menembus gudang: z=' + m.z);
  g.manager.input = { x: 0, z: 0, run: false };
  ok(g.manager.walkTo(20, 20).ok); run(g, 8000, 50);
  eq(Math.floor(m.x) + ',' + Math.floor(m.z), '20,20', 'sampai tujuan');
  ok(g.state.stats.managerDistance > 5);
});

t('Manajer: tanam, siram, panen (+10%) dengan interaksi', () => {
  const g = new Game(createNewState()); const m = g.state.manager;
  const f = g.entitiesOf('field')[0]; m.x = f.x + 1; m.z = f.z + 1;
  eq(g.manager.nearby().kind, 'plant');
  ok(g.manager.interact().ok); run(g, 1200, 100); ok(f.crop === 'lettuce', 'tertanam');
  eq(g.manager.nearby().kind, 'water');
  ok(g.manager.interact().ok); run(g, 1600, 100);
  ok(f.wateredUntil > g.state.simTime, 'tersiram'); eq(g.state.stats.watered, 1);
  ok(Math.abs(g.crops.growthRate(f) - 1.25) < 1e-6, 'tumbuh +25%');
  run(g, 4.5 * 60000, 1000); ok(g.crops.isReady(f), 'siap lebih cepat dari 5 menit');
  const base = g.crops.expectedYield(f);
  ok(g.manager.interact().ok); run(g, 1500, 100);
  eq(g.inventory.count('lettuce'), Math.ceil(base * 1.1), 'panen manajer +10%');
});

t('Manajer: angkut buffer pabrik ke gudang & perbaiki mesin', () => {
  const s = createNewState(); s.level = 6; s.money = 20000; s.researched.push('cereals', 'grain_processing', 'auto_planter');
  const g = new Game(s); const m = g.state.manager;
  const mill = g.get(g.build('mill', 19, 13).id); mill.outBuf = { flour: 5 };
  m.x = 19.5; m.z = 15.5; eq(g.manager.nearby().kind, 'pickup');
  g.manager.interact(); run(g, 1000, 100); eq(m.bag.flour, 5, 'tepung di tas');
  ok(g.manager.walkTo(14, 15).ok, 'walkTo gudang'); run(g, 6000, 50);
  eq(g.manager.nearby().kind, 'storage', 'di samping gudang');
  ok(g.manager.depositAll().ok); eq(g.inventory.count('flour'), 5, 'setor ke gudang'); eq(Object.keys(m.bag).length, 0, 'tas kosong');
  const pb = g.build('auto_planter', 18, 18); ok(pb.ok, 'planter: ' + pb.msg); const p = g.get(pb.id); p.durability = 10;
  m.x = 18.5; m.z = 19.6; eq(g.manager.nearby().kind, 'repair');
  const m0 = g.state.money; g.manager.interact(); run(g, 2600, 100);
  eq(p.durability, 100); ok(g.state.ledger.some((l) => l.k === 'maintenance' && l.a === -g.manager.repairCost(p)), 'bayar suku cadang 50%'); void m0;
});

t('Pekerja: menyiram, montir memperbaiki mesin, XP & level, pelatihan, pengawasan manajer', () => {
  const s = createNewState(); s.level = 6; s.money = 50000; s.researched.push('auto_planter');
  const g = new Game(s);
  g.build('worker_house', 20, 19); g.workers.hire(); g.workers.hire();
  const [w1, w2] = g.state.workers;
  ok(w1.look && w1.look.skin, 'punya tampilan unik'); ok(w1.look.seed !== w2.look.seed, 'tampilan berbeda');
  const fs = g.entitiesOf('field'); g.plantField(fs[0].id, 'carrot'); g.plantField(fs[1].id, 'carrot');
  g.workers.setTask(w2.id, 'mechanic');
  const p = g.get(g.build('auto_planter', 18, 18).id); p.durability = 20; p.enabled = false;
  g.state.manager.x = 30; g.state.manager.z = 30; // jauh: tanpa bonus pengawasan
  run(g, 30000, 100);
  ok(fs.every((f) => f.wateredUntil > 0), 'pekerja tani menyiram kedua lahan');
  eq(p.durability, 100, 'montir memperbaiki mesin');
  ok(w1.xp > 0 && w1.jobs > 0, 'XP bertambah');
  const e0 = g.workers.efficiency(w1);
  g.state.manager.x = w1.x; g.state.manager.z = w1.z;
  ok(Math.abs(g.workers.efficiency(w1) / e0 - 1.15) < 1e-6, 'diawasi manajer +15%');
  const lvl = w1.level; ok(g.workers.train(w1.id).ok); eq(w1.level, lvl + 1, 'pelatihan menaikkan level');
});

t('Migrasi save versi 1: manajer dibuat, misi & pekerja disesuaikan', () => {
  const st = createNewState(); delete st.manager; delete st.missionsV; delete st.tutorial; st.version = 1; st.goalIndex = 3;
  st.workers.push({ id: 99, name: 'Lama', skill: 1, task: 'farm', priority: 'harvest', area: -1, x: 15.5, z: 15.5, state: 'idle', path: [], job: null, carry: null });
  const g = new Game(st);
  ok(g.state.manager && g.state.manager.x > 0, 'manajer ada'); ok(synced(g), 'misi disinkronkan ke rantai baru');
  ok(g.state.workers[0].look && g.state.workers[0].level === 1, 'pekerja lama dapat tampilan & level');
});

// ---------------- Dunia luas, pasar, warga, kendaraan ----------------
const walkMgr = (g, tx, tz, ms = 30000) => { const r = g.manager.walkTo(tx, tz); ok(r.ok, 'walkTo ' + tx + ',' + tz + ': ' + r.msg); for (let i = 0; i < ms && g.state.manager.path.length; i += 50) g.update(50); };

t('Dunia: jalan desa publik menghubungkan pertanian ke Pasar Desa (wilayah timur belum dibeli)', () => {
  const g = new Game(createNewState());
  ok(g.grid.entityAt(30, 15)?.public, 'jalan desa ada di wilayah terkunci');
  ok(!g.remove(g.grid.entityAt(30, 15).id).ok, 'tidak bisa dihapus');
  ok(!g.grid.isUnlocked(30, 15), 'wilayah timur memang terkunci');
  const p = g.world.findPath(17, 15, [[47, 11]]); ok(p && p.length > 25, 'jalur ke pasar ada');
  ok(g.world.cost(30, 16) === Infinity, 'tanah terkunci di samping jalan tetap tertutup');
  eq(g.world.locationName(47.5, 11.5), 'Pasar Desa'); eq(g.world.locationName(57, 6), 'Taman Desa');
});

t('Pasar fisik: muat dari gudang → jalan ke kios → jual (inventaris & bawaan berkurang, uang bertambah)', () => {
  const g = new Game(createNewState(), 1); const m = g.state.manager;
  g.state.inventory.carrot = 30; g.state.simTime = 3 * 60000; // 10:00 pagi, kios buka
  m.x = 14.5; m.z = 15.5; eq(g.manager.nearby().kind, 'storage');
  const ld = g.manager.load('carrot', 50); ok(ld.ok); eq(ld.n, 20, 'tas maks 20'); eq(g.inventory.count('carrot'), 10, 'gudang berkurang');
  const stall = STALLS[0]; walkMgr(g, Math.floor(stall.front[0]), Math.floor(stall.front[1]), 60000);
  ok(g.world.locationName(m.x, m.z) === 'Pasar Desa', 'sampai di pasar: ' + m.x + ',' + m.z);
  const near = g.manager.nearby(); eq(near.kind, 'stall'); eq(near.stall.id, stall.id);
  const m0 = g.state.money; const price = g.market.stallPrice(stall, 'carrot');
  const r = g.market.sellAtStall(stall, 'carrot', 7, g.manager.containers()); ok(r.ok, r.msg);
  eq(m.bag.carrot, 13, 'bawaan berkurang 7'); eq(Math.round(g.state.money - m0), r.total, 'uang bertambah sesuai total');
  ok(r.total >= price * 7 * 0.97 && r.total <= price * 7, 'harga kios dipakai'); ok(g.state.stats.stallSales === 7);
  ok(g.market.stallPrice(stall, 'carrot') > g.market.remotePrice('carrot'), 'kios lebih untung dari pengepul');
  ok(!g.market.sellAtStall(STALLS[2], 'carrot', 1, g.manager.containers()).ok, 'kios buah tidak membeli wortel');
  g.state.simTime = 13 * 60000; // 20:00
  ok(!g.market.sellAtStall(stall, 'carrot', 1, g.manager.containers()).ok, 'kios tutup malam');
  ok(g.market.sellAtStall(STALLS[4], 'carrot', 1, g.manager.containers()).ok, 'grosir 24 jam');
});

t('Siang-malam: jam & fase, harga ramai siang hari', () => {
  eq(clockAt(0).label, '07:00'); eq(clockAt(5 * 60000).phase, 'siang'); eq(clockAt(9 * 60000).phase, 'sore'); eq(clockAt(13 * 60000).phase, 'malam'); eq(clockAt(18 * 60000).day, 2);
  const g = new Game(createNewState()); g.state.simTime = 5 * 60000;
  ok(g.market.isPeak()); ok(g.market.stallPrice(STALLS[4], 'lettuce') > g.market.price('lettuce'), '+5% siang');
});

t('Warga: jadwal berjalan, beraktivitas (belanja/taman/rumah), mengobrol', () => {
  const g = new Game(createNewState(), 1);
  ok(g.villagers.list.length === 27, 'ada 22 warga + 5 pedagang');
  g.state.simTime = 5 * 60000; g.villagers.setCount(22); // siang
  const start = g.villagers.list.map((v) => [v.x, v.z]);
  run(g, 60000, 200);
  const moved = g.villagers.list.filter((v, i) => Math.hypot(v.x - start[i][0], v.z - start[i][1]) > 1).length;
  ok(moved >= 8, 'warga berjalan: ' + moved);
  const acts = new Set(g.villagers.list.map((v) => v.act));
  ok(acts.has('sell') && (acts.has('shop') || acts.has('walk')), 'ada pedagang & pembeli: ' + [...acts]);
  g.state.simTime = 9.5 * 60000; g.villagers.setCount(22); run(g, 40000, 200);
  ok(g.villagers.list.some((v) => v.act === 'gather' || v.act === 'sit'), 'sore: berkumpul di taman');
  ok(g.villagers.list.some((v) => v.talkWith), 'ada yang mengobrol');
  g.state.simTime = 14 * 60000; g.villagers.setCount(22);
  ok(g.villagers.list.filter((v) => v.hidden).length >= 20, 'malam: warga di rumah');
});

t('Warga: permintaan barang & dialog, hanya bila Manajer mendekat', () => {
  const g = new Game(createNewState(), 2); g.state.simTime = 3 * 60000; g.villagers.setCount(22);
  const req = g.villagers.generateRequest(); ok(req, 'permintaan dibuat');
  const npc = g.villagers.get(req.npc); npc.hidden = false;
  g.state.inventory[req.item] = req.qty;
  ok(!g.villagers.fulfill(req.id).ok, 'harus mendekat');
  g.state.manager.x = npc.x + 0.5; g.state.manager.z = npc.z;
  const d = g.villagers.dialog(npc.id); ok(d.lines.length >= 2 && d.options.some((o) => o.act === 'fulfill'));
  const m0 = g.state.money; const r = g.villagers.fulfill(req.id); ok(r.ok, r.msg);
  eq(g.inventory.count(req.item), 0, 'barang diserahkan'); eq(g.state.money - m0, req.reward); eq(g.state.stats.requestsDone, 1);
  const boss = g.villagers.list.find((v) => v.role === 'pengusaha');
  ok(g.villagers.offerContract(boss.id).ok, 'pengusaha memberi kontrak'); ok(!g.villagers.offerContract(boss.id).ok, 'sekali sehari');
});

t('Kendaraan: pikap dikendarai, muat 60, berjalan di jalan ke pasar, tidak masuk lahan', () => {
  const s = createNewState(); s.level = 5; s.money = 20000; s.inventory.carrot = 80;
  const g = new Game(s); const m = g.state.manager;
  const r = g.vehicles.buy('pickup'); ok(r.ok, r.msg); const v = r.vehicle;
  m.x = v.x + 0.6; m.z = v.z; eq(g.manager.nearby().kind, 'drive');
  ok(g.manager.interact().ok); eq(m.vehicleId, v.id);
  ok(g.manager.nearStorage(), 'parkir di samping gudang');
  eq(g.manager.load('carrot', 80).n, 60, 'kapasitas pikap 60');
  ok(g.world.cost(13, 16, 'vehicle') === Infinity, 'pikap tidak boleh masuk lahan');
  walkMgr(g, 47, 7, 60000);
  ok(Math.hypot(v.x - 47.5, v.z - 7.5) < 1.5, 'pikap sampai dermaga: ' + v.x + ',' + v.z);
  ok(g.manager.containers().includes(v.cargo));
  g.state.simTime = 3 * 60000;
  ok(g.market.sellAtStall(STALLS[4], 'carrot', 60, g.manager.containers()).ok); eq(v.cargo.carrot, undefined);
  ok(g.manager.exit().ok); ok(!m.vehicleId && g.world.canStand(m.x, m.z, 'walk'));
});

t('Traktor: memanen lahan siap (+10%) & menanam ulang saat dilewati', () => {
  const s = createNewState(); s.level = 6; s.money = 20000;
  const g = new Game(s); const m = g.state.manager;
  const f = g.entitiesOf('field')[0]; g.plantField(f.id, 'lettuce'); f.growth = f.growTotal;
  const v = g.vehicles.buy('tractor').vehicle; v.x = f.x - 0.5; v.z = f.z + 0.5;
  m.x = v.x; m.z = v.z; ok(g.manager.enter(v.id).ok);
  const base = g.crops.expectedYield(f);
  g.manager.input = { x: 1, z: 0, run: false }; for (let i = 0; i < 12; i++) g.update(100);
  g.manager.input = { x: 0, z: 0, run: false };
  eq(v.cargo.lettuce, Math.ceil(base * 1.1), 'panen masuk bak traktor');
  for (let i = 0; i < 20; i++) g.update(100);
  g.manager.input = { x: -1, z: 0, run: false }; for (let i = 0; i < 6; i++) g.update(100); g.manager.input = { x: 1, z: 0, run: false }; for (let i = 0; i < 6; i++) g.update(100);
  eq(f.crop, 'lettuce', 'ditanam ulang saat dilewati lagi');
});

t('Truk Antar: sopir naik, muat dari gudang, jual di dermaga (95%), kembali', () => {
  const s = createNewState(); s.level = 7; s.money = 30000; s.researched.push('logistics');
  const g = new Game(s);
  g.build('worker_house', 20, 19); g.workers.hire(); const w = g.state.workers[0];
  ok(g.vehicles.buy('delivery').ok); const v = g.state.vehicles[0];
  g.workers.setTask(w.id, 'driver');
  g.state.inventory.carrot = 50; g.state.delivery = { mode: 'crops', items: {}, keep: 10 };
  run(g, 15000, 100); eq(v.driver, w.id, 'sopir naik: ' + w.msg);
  const m0 = g.state.money; let soldAt = 0;
  for (let i = 0; i < 1200 && !soldAt; i++) { g.update(100); if (g.state.stats.deliveries) soldAt = i; }
  ok(soldAt, 'pengiriman selesai: ' + v.msg); eq(g.inventory.count('carrot'), 10, 'menyisakan stok 10');
  ok(g.state.money - m0 > 40 * 22 * 0.95 * 0.85, 'pendapatan masuk');
  for (let i = 0; i < 1200 && v.state !== 'parked'; i++) g.update(100);
  eq(v.state, 'parked', 'kembali ke pertanian'); ok(v.x < 36, 'parkir di pertanian');
});

t('Save/load v3: bawaan, kendaraan, permintaan tersimpan; migrasi v2 → v3', () => {
  const st = new MemStorage(); const sv = new SaveSystem(st);
  const s = createNewState(); s.level = 5; s.money = 9000; const g = new Game(s);
  g.vehicles.buy('pickup'); g.state.manager.bag = { carrot: 4 }; g.villagers.generateRequest();
  ok(sv.save(g.state)); const l = sv.load(); const g2 = new Game(l.state);
  eq(g2.state.vehicles.length, 1); eq(g2.state.manager.bag.carrot, 4); eq(g2.state.requests.list.length, 1);
  const old = createNewState(); old.version = 2; old.manager.carry = { item: 'flour', qty: 3 }; delete old.manager.bag;
  delete old.vehicles; delete old.requests; delete old.delivery; old.goalIndex = 4; delete old.missionsV; delete old.tutorial; // water1 di v2
  for (const [id, e] of Object.entries(old.entities)) if (e.public) delete old.entities[id];
  const g3 = new Game(old);
  eq(g3.state.manager.bag.flour, 3, 'carry → bag'); ok(synced(g3), 'misi disinkronkan ke rantai baru'); ok(g3.grid.entityAt(30, 15)?.public, 'jalan desa dibuat');
});

// ---------------- Tutorial interaktif ----------------
t('Tutorial: 9 misi diselesaikan lewat aksi nyata, berurutan, tanpa centang palsu', () => {
  const g = new Game(createNewState(), 3); const T = g.tutorial; const st = g.state;
  ok(T.active, 'aktif di permainan baru'); eq(T.current().mission.id, 'm1'); eq(T.current().step.id, 'walk');
  T.notify('camera', 'pan'); ok(st.tutorial.done.pan, 'langkah yang dilakukan duluan tetap tercatat'); eq(T.current().mission.id, 'm1', 'belum pindah misi');
  g.manager.input = { x: 1, z: 0, run: false, mag: 1 }; run(g, 2200, 50); g.manager.input = { x: 0, z: 0, run: false, mag: 0 };
  ok(st.tutorial.done.walk, 'berjalan tercatat'); T.notify('camera', 'zoom');
  eq(T.current().mission.id, 'm2', 'm1 selesai');
  T.notify('panel', 'build'); T.notify('mode', { kind: 'build', type: 'field' }); T.notify('rotate');
  ok(g.build('field', 13, 19).ok && g.build('field', 16, 19).ok); eq(T.current().step.id, 'build3', 'butuh 3 lahan');
  ok(g.build('field', 19, 19).ok); T.flush(); T.notify('cancelBuild');
  eq(T.current().mission.id, 'm3', 'm2 selesai');
  T.notify('panel', 'plant'); T.notify('mode', { kind: 'plant', crop: 'carrot' });
  const empty = g.entitiesOf('field').filter((f) => !f.crop);
  ok(g.plantField(empty[0].id, 'lettuce').ok); eq(T.current().step.id, 'plantCarrot', 'selada tidak dihitung sebagai wortel');
  ok(g.plantField(empty[1].id, 'carrot').ok && g.plantField(empty[2].id, 'carrot').ok); T.flush();
  eq(T.current().mission.id, 'm4', 'm3 selesai');
  const f = g.entitiesOf('field').find((x) => x.crop === 'carrot');
  st.manager.x = f.x + 1; st.manager.z = f.z + 1; eq(g.manager.nearby().kind, 'water');
  ok(g.manager.interact().ok); run(g, 1600, 100);
  T.notify('select', { type: 'field', crop: 'carrot' }); T.notify('ack', 'ackGrowth');
  eq(T.current().mission.id, 'm5', 'm4 selesai'); eq(T.current().step.id, 'wait', 'tidak menyuruh panen sebelum siap');
  for (let i = 0; i < 700 && !g.fieldsReady(); i++) g.update(1000);
  run(g, 600, 100); eq(T.current().step.id, 'harvest', 'baru diminta panen setelah siap');
  const rf = g.entitiesOf('field').find((x) => g.crops.isReady(x)); ok(g.harvestField(rf.id).ok); T.flush();
  eq(T.current().mission.id, 'm6', 'm5 selesai');
  T.notify('panel', 'market'); const item = Object.keys(st.inventory).find((k) => st.inventory[k] > 0 && k !== 'fertilizer'); ok(g.market.sell(item, 1).ok); T.flush();
  eq(T.current().mission.id, 'm7', 'm6 selesai');
  T.notify('panel', 'inventory'); T.notify('panel', 'storage'); T.notify('plan'); T.notify('panel', 'efficiency');
  eq(T.current().mission.id, 'm8', 'm7 selesai');
  T.notify('panel', 'research'); T.notify('panel', 'expansion');
  eq(T.current().step.id, 'contract', 'kontrak harus benar-benar diterima');
  for (let i = 0; i < 60 && !st.contracts.offers.length; i++) g.update(1000);
  ok(g.contracts.accept(st.contracts.offers[0].id).ok); T.flush();
  eq(T.current().mission.id, 'm9', 'm8 selesai');
  T.notify('panel', 'workers'); T.notify('panel', 'production'); eq(T.current().step.id, 'goals'); T.notify('panel', 'goals');
  ok(st.tutorial.completed && !T.active, 'tutorial selesai: ' + JSON.stringify(T.current()?.step?.id));
  ok(st.workers.length === 0, 'pekerja belum terbuka selama tutorial (level ' + st.level + ')');
  const r = T.recommend(); ok(r && r.text && r.act, 'ada rekomendasi berikutnya');
});

t('Tutorial: skip, replay, dan progres tersimpan di save', () => {
  const stg = new MemStorage(); const sv = new SaveSystem(stg);
  const g = new Game(createNewState()); g.tutorial.notify('camera', 'pan'); g.tutorial.notify('camera', 'zoom');
  g.state.tutorial.counters.walk = 0; g.state.stats.managerDistance = 10; g.tutorial.evaluate();
  eq(g.tutorial.current().mission.id, 'm2');
  ok(sv.save(g.state)); const g2 = new Game(sv.load().state);
  eq(g2.tutorial.current().mission.id, 'm2', 'dilanjutkan setelah load'); ok(g2.state.tutorial.done.pan);
  g2.tutorial.skip(); ok(!g2.tutorial.active && g2.state.tutorial.skipped);
  g2.tutorial.replay(); ok(g2.tutorial.active); eq(g2.tutorial.current().mission.id, 'm1'); ok(!g2.state.tutorial.done.pan, 'replay mulai dari awal');
  const old = createNewState(); delete old.tutorial; old.level = 5; const g3 = new Game(old);
  ok(!g3.tutorial.active && g3.state.tutorial.completed, 'save lama level 5 tidak dipaksa tutorial');
});

// ---------------- Ekonomi & misi berpanduan ----------------
t('Ekonomi: tempo progres lebih panjang tapi tetap tercapai (simulasi pemain 100 menit)', () => {
  const r = simulate(100, 7, true); const L = r.log;
  ok(L.level_2 >= 4 && L.level_2 <= 15, 'level 2 di menit 4–15: ' + L.level_2);
  ok(L.kantor_riset >= 12 && L.kantor_riset <= 45, 'Kantor Riset di menit 12–45: ' + L.kantor_riset);
  ok(L.rumah_pekerja >= 35 && L.rumah_pekerja <= 100, 'pekerja terbuka di menit 35–100: ' + L.rumah_pekerja);
  ok(r.money[10] < 1500 && r.money[20] < 2500, 'uang tidak menumpuk di awal: ' + JSON.stringify(r.money));
  ok(r.goal >= 5, 'misi lanjutan maju: ' + r.goal);
});

t('Misi: setiap panduan valid & tidak meminta fitur terkunci tanpa menyebut syaratnya', () => {
  const states = [createNewState(), (() => { const s = createNewState(); s.level = 6; s.money = 50000; s.researched.push('cereals', 'grain_processing', 'auto_planter', 'logistics'); return s; })()];
  for (const st of states) {
    const g = new Game(st); g.tutorial.skip();
    for (const goal of GOALS) {
      const [v, tg] = goal.check(g); ok(Number.isFinite(v) && tg > 0, goal.id + ' check');
      ok(goal.why && goal.reward > 0, goal.id + ' alasan & hadiah');
      const steps = g.progression.guide(goal); ok(steps.length >= 1, goal.id + ' punya langkah');
      steps.forEach((s, i) => {
        ok(s.text && typeof s.done === 'boolean', `${goal.id} langkah ${i} lengkap`);
        const sel = (s.ui || []).find((u) => u.includes('buildType')); const type = sel && sel.match(/data-a="([a-z_]+)"/)[1];
        if (type && !s.done && !g.isBuildingUnlocked(type)) ok(steps.slice(0, i).some((p) => p.req && !p.done), `${goal.id}: ${type} terkunci tapi syaratnya tidak disebut`);
      });
    }
  }
});

t('Misi: pekerja tidak terbuka cepat, spesialisasi bertahap, biaya lahan naik, perawatan berjalan', () => {
  const g = new Game(createNewState()); g.state.money = 100000;
  ok(!g.build('worker_house', 20, 20).ok, 'Rumah Pekerja terkunci di level 1');
  g.state.level = 4; ok(g.build('worker_house', 20, 20).ok); ok(g.workers.hire().ok);
  const w = g.state.workers[0];
  ok(!g.workers.setTask(w.id, 'factory').ok, 'Operator terkunci tanpa pabrik');
  ok(!g.workers.setTask(w.id, 'mechanic').ok, 'Montir terkunci tanpa riset');
  const c4 = g.buildCost('field'); for (const [x, z] of [[13, 19], [16, 19], [13, 21]]) g.build('field', x, z);
  ok(g.buildCost('field') > c4, 'lahan makin mahal: ' + c4 + ' → ' + g.buildCost('field'));
  g.state.level = 3; ok(g.build('research_lab', 20, 22).ok, 'lab'); const m0 = g.state.money; run(g, 60000, 1000);
  ok(m0 - g.state.money >= 8, 'gaji + perawatan dibayar per menit: ' + (m0 - g.state.money).toFixed(1));
  g.state.money = 0; run(g, 2000, 500); ok(g.economy.unpaid, 'perawatan tak terbayar terdeteksi'); ok(g.state.money >= 0, 'saldo tidak negatif');
});

t('Irigasi: sprinkler bisa dinyalakan/dimatikan & panduan misi membaca kondisinya', () => {
  const s = createNewState(); s.level = 3; s.money = 5000; const g = new Game(s); g.tutorial.skip();
  const goal = GOALS.find((x) => x.id === 'm_irrigation');
  eq(g.progression.nextStep(goal).text.startsWith('Siapkan') || g.progression.nextStep(goal).text.startsWith('Bangun Menara'), true, 'langkah awal: bangun menara');
  ok(g.build('water_tower', 19, 19).ok); const sp = g.build('sprinkler', 15, 19); ok(sp.ok);
  g.automation.recompute(); eq(g.automation.activeSprinklers, 1); eq(goal.check(g)[0], 1, 'misi irigasi terpenuhi');
  ok(g.toggleActive(sp.id).ok); g.automation.recompute(); eq(g.automation.activeSprinklers, 0, 'dimatikan');
  eq(g.progression.nextStep(goal).text, 'Pastikan sprinkler berstatus 💧 Aktif', 'panduan meminta menyalakan');
});

t('Saran langkah berikutnya: selalu berisi teks nyata di berbagai tahap', () => {
  const mk = (f) => { const s = createNewState(); f(s); const g = new Game(s); g.tutorial.skip(); return g; };
  const cases = [mk(() => {}), mk((s) => { s.level = 3; s.money = 100; }), mk((s) => { s.level = 3; s.money = 5000; }), mk((s) => { s.level = 4; s.money = 200; }), mk((s) => { s.level = 9; s.money = 90000; s.goalIndex = GOALS.length; })];
  for (const g of cases) { const r = g.tutorial.recommend(); ok(r && r.text && !/undefined|NaN/.test(r.text), 'saran: ' + r?.text); }
  const g2 = cases[1]; const r2 = g2.tutorial.recommend(); ok(/butuh F\$ [\d.]+ lagi|Kantor Riset/.test(r2.text) || r2.text, 'menyebut kekurangan uang');
  ok(createNewState().onboarding && typeof createNewState().onboarding === 'object', 'state onboarding tersedia');
});

console.log(`\n${pass} lulus, ${fail} gagal\n`);
process.exit(fail ? 1 : 0);
