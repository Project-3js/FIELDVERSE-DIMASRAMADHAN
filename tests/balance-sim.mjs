// Simulasi "pemain bot" untuk mengukur tempo ekonomi FIELDVERSE.
// Bot bermain wajar & konservatif: menanam tanaman paling untung, memanen, menjual ke pengepul (85%),
// menerima kontrak yang bisa dipenuhi, lalu berinvestasi bertahap (lahan → riset → gudang → irigasi → pekerja).
// Jalankan: node tests/balance-sim.mjs
import { Game } from '../src/game/Game.js';
import { createNewState } from '../src/game/GameState.js';
import { CROPS } from '../src/data/crops.js';
import { ITEMS } from '../src/data/items.js';
import { RESEARCH } from '../src/data/research.js';

import { STALLS } from '../src/data/town.js';

// realistic=true: meniru pemain yang menyelesaikan tutorial (hadiah misi tutorial ±490 uang & ±380 XP
// tersebar di 20 menit pertama) dan membawa 20 barang ke kios Pasar Desa tiap 8 menit.
export function simulate(minutes = 90, seed = 7, realistic = true) {
  const g = new Game(createNewState(), seed, { villagers: 0 });
  g.tutorial.skip();
  const TUT = [[3, 30, 40], [5, 40, 50], [7, 40, 60], [9, 40, 70], [14, 60, 80], [15, 50, 90], [17, 50, 100], [19, 80, 110], [21, 100, 120]];
  const s = g.state; const log = {}; const money = {};
  const mark = (k) => { if (log[k] === undefined) log[k] = +(s.simTime / 60000).toFixed(1); };
  const spots = [];
  for (let z = 12; z <= 22; z += 2) for (let x = 12; x <= 22; x += 2) spots.push([x, z]);
  const place = (type) => { for (const [x, z] of spots) if (g.grid.canPlace(type, x, z, 0).ok) return g.build(type, x, z, 0); return { ok: false }; };
  const best = () => g.market.bestCrops().filter((c) => !CROPS[c.id].needsWater && !CROPS[c.id].needsFertilizer)[0]?.id || 'lettuce';
  for (let sec = 0; sec < minutes * 60; sec++) {
    g.update(1000);
    if (realistic) for (const [mm, money, xp] of TUT) if (sec === mm * 60) { g.economy.earn(money, 'bonus'); g.progression.addXp(xp); }
    if (realistic && sec % 480 === 0 && sec > 0 && g.market.stallOpen(STALLS[4])) {
      const bag = {}; let n = 0;
      for (const id of Object.keys(s.inventory)) if (ITEMS[id].category === 'crop' && n < 20) { const q = Math.min(20 - n, s.inventory[id]); if (q > 0 && g.inventory.remove(id, q)) { bag[id] = q; n += q; } }
      for (const id of Object.keys(bag)) g.market.sellAtStall(STALLS[4], id, bag[id], [bag]);
    }
    if (sec % 5) continue;
    for (const f of g.entitiesOf('field')) {
      if (g.crops.isReady(f)) { if (!g.harvestField(f.id).ok) for (const id of Object.keys(s.inventory)) if (ITEMS[id].category === 'crop') g.market.sell(id, s.inventory[id]); }
      if (!f.crop && g.economy.canAfford(30)) g.plantField(f.id, best());
    }
    // kontrak yang barangnya kita tanam
    for (const o of s.contracts.offers) if (CROPS[o.item] && g.crops.isUnlocked(o.item) && s.contracts.active.length < 1) g.contracts.accept(o.id);
    for (const a of s.contracts.active) if (g.inventory.count(a.item) > 0) g.contracts.deliver(a.id);
    // jual hasil panen yang tidak dibutuhkan kontrak
    const keep = new Set(s.contracts.active.map((a) => a.item));
    if (g.inventory.used() > 30) for (const id of Object.keys(s.inventory)) if (ITEMS[id].category === 'crop' && !keep.has(id)) g.market.sell(id, s.inventory[id]);
    const m = () => s.money;
    // investasi bertahap dengan cadangan
    if (g.countType('field') < 6 && m() > g.buildCost('field') + 60) place('field');
    else if (s.level >= 3 && !g.countType('research_lab') && m() > 1000) { if (place('research_lab').ok) mark('kantor_riset'); }
    else if (g.research.labs() && !s.currentResearch) { const id = ['cereals', 'seeds_1', 'horticulture', 'fertilizer_tech', 'grain_processing', 'storage_1'].find((r) => g.research.check(r).ok && m() > RESEARCH[r].cost + 150); if (id) { g.research.start(id); mark('riset_mulai'); } }
    if (g.countType('warehouse') < 2 && g.countType('research_lab') && m() > 700) place('warehouse');
    if (s.level >= 3 && !g.countType('water_tower') && g.countType('warehouse') >= 2 && m() > 1100) { place('water_tower'); }
    if (g.countType('water_tower') && g.countType('sprinkler') < 2 && m() > 300) place('sprinkler');
    if (s.level >= 4 && !g.countType('worker_house') && m() > 800) { if (place('worker_house').ok) mark('rumah_pekerja'); }
    if (g.countType('worker_house') && s.workers.length < 2 && m() > 500) { if (g.workers.hire().ok) { mark('pekerja_pertama'); for (const f of g.entitiesOf('field')) f.plannedCrop = best(); } }
    if (g.countType('field') >= 6 && g.countType('field') < 10 && g.countType('research_lab') && m() > g.buildCost('field') + 900) place('field');
    for (const lv of [2, 3, 4, 5, 6]) if (s.level >= lv) mark(`level_${lv}`);
    if (s.researched.length) mark('riset_selesai');
    for (const t of [10, 20, 30, 45, 60, 90]) if (sec === t * 60) money[t] = Math.round(s.money);
  }
  return { log, money, goal: s.goalIndex, level: s.level, earned: Math.round(s.stats.earned), workers: s.workers.length, fields: g.countType('field') };
}

if (process.argv[1] && process.argv[1].endsWith('balance-sim.mjs')) {
  const r = simulate(Number(process.argv[2]) || 90);
  console.log(JSON.stringify(r, null, 1));
}
