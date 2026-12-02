import { formatMoney, formatDuration, escapeHtml as esc } from '../core/utils.js';
import { BUILDINGS, isProduction, isMachine, isStorage } from '../data/buildings.js';
import { ITEMS } from '../data/items.js';
import { CROPS, CROP_LIST, STAGE_NAMES } from '../data/crops.js';
import { RESEARCH } from '../data/research.js';
import { REGIONS } from '../data/regions.js';
import { FACTORY_STATUS } from '../systems/ProductionSystem.js';
import { MACHINE_STATUS } from '../systems/AutomationSystem.js';
import { TASKS } from '../systems/WorkerSystem.js';
import { chunkIndexOf } from '../core/utils.js';
import { btn } from './panels.js';
import { ACTION_LABEL } from '../systems/ManagerSystem.js';
import { BUILDS, OUTFITS, LEVEL_XP, LEVEL_TITLES, trainCost } from '../data/characters.js';
import { SUPERVISE_RADIUS, WORKER_MAX_LEVEL } from '../core/constants.js';
import { STALLS } from '../data/town.js';
import { VEHICLES } from '../data/vehicles.js';
import { VILLAGER_ROLES } from '../data/names.js';
import { cargoTotal } from '../systems/cargo.js';

const bar = (pct, cls = '') => `<div class="bar ${cls}"><div class="bar-fill" style="width:${Math.max(0, Math.min(100, pct))}%"></div></div>`;
const row = (k, v) => `<div class="stat-row"><span>${k}</span><b>${v}</b></div>`;
const stars = (q) => '★'.repeat(q) + '☆'.repeat(3 - q);

// Panel detail untuk objek atau pekerja yang dipilih
export function renderInspector(ui, g, sel) {
  if (sel.kind === 'worker') return workerHtml(ui, g, g.workers.get(sel.id));
  if (sel.kind === 'manager') return managerHtml(ui, g);
  if (sel.kind === 'npc') return npcHtml(ui, g, g.villagers.get(sel.id));
  if (sel.kind === 'vehicle') return vehicleHtml(ui, g, g.vehicles.get(sel.id));
  if (sel.kind === 'stall') return stallHtml(ui, g, STALLS.find((s) => s.id === sel.id));
  const e = g.get(sel.id); if (!e) return '';
  const d = BUILDINGS[e.type];
  let body = '';
  const common = `<div class="row wrap">${btn('Pindahkan', 'moveSel', e.id, '', { cls: 'sm' })}${btn('Putar', 'rotateSel', e.id, '', { cls: 'sm' })}${btn('Hapus', 'removeSel', e.id, '', { cls: 'sm danger' })}</div>`;

  if (e.type === 'field') {
    const unlocked = CROP_LIST.filter((id) => g.crops.isUnlocked(id));
    if (e.crop) {
      const c = CROPS[e.crop]; const st = g.crops.stage(e); const ready = g.crops.isReady(e);
      body += row('Tanaman', `${ITEMS[e.crop].icon} ${c.name}`) + row('Tahap', STAGE_NAMES[st]) + bar(e.growth / e.growTotal * 100)
        + row(ready ? 'Status' : 'Sisa waktu', ready ? '<span class="pos">Siap panen!</span>' : ui.fmtRemain(e))
        + row('Kecepatan tumbuh', `${Math.round(g.crops.growthRate(e) * 100)}%`)
        + row('Kualitas', stars(g.crops.quality(e))) + row('Perkiraan hasil', `${g.crops.expectedYield(e)} unit`);
      if (ready) body += btn('Panen sekarang', 'harvestSel', e.id, '', { cls: 'primary' });
    } else {
      body += `<p class="note">Lahan kosong. Pilih tanaman untuk ditanam:</p><div class="chips">${unlocked.map((id) => btn(`${ITEMS[id].icon} ${CROPS[id].name}`, 'fieldPlant', e.id, id, { cls: 'sm' })).join('')}</div>`;
    }
    body += row('Irigasi', e.irrigated ? '💧 Ya (+tumbuh, +kualitas)' : 'Tidak') + row('Pupuk', e.fertilized ? '🧪 Ya' : 'Tidak');
    const reg = REGIONS[chunkIndexOf(e.x, e.z)];
    if (Object.keys(reg.bonus).length) body += `<p class="note">Bonus wilayah ${esc(reg.name)}: ${esc(reg.desc)}</p>`;
    body += `<div class="sub">Tanaman rencana <small>(dipakai pekerja & penanam otomatis)</small></div><div class="chips">${btn('Tidak ada', 'fieldPlan', e.id, 'none', { cls: 'sm ' + (!e.plannedCrop ? 'on' : '') })}${unlocked.map((id) => btn(`${ITEMS[id].icon}`, 'fieldPlan', e.id, id, { cls: 'sm ' + (e.plannedCrop === id ? 'on' : ''), title: CROPS[id].name })).join('')}</div>`;
  } else if (isProduction(e.type)) {
    const r = d.recipe; const buf = e.outBuf || {}; const bt = Object.values(buf).reduce((a, n) => a + n, 0);
    body += row('Resep', `${Object.entries(r.in).map(([id, n]) => `${n}${ITEMS[id].icon}`).join('+')} → ${Object.entries(r.out).map(([id, n]) => `${n}${ITEMS[id].icon}`).join(' ')}`)
      + row('Waktu dasar', `${r.time} dtk · biaya ${formatMoney(r.cost)}/siklus`)
      + row('Status', `<span class="${e.status === 'running' ? 'pos' : 'neg'}">${FACTORY_STATUS[e.status] || 'Siap'}</span>`)
      + bar(e.running ? e.progress / e.cycle * 100 : 0)
      + row('Bahan di gudang', Object.keys(r.in).map((id) => `${ITEMS[id].icon} ${g.inventory.count(id)}`).join(' · '))
      + row('Buffer hasil', `${bt}/20 ${Object.entries(buf).map(([id, n]) => `${n}${ITEMS[id].icon}`).join(' ')}`)
      + row('Operator', e.operatorId ? esc(g.workers.get(e.operatorId)?.name || '-') : g.mods().autoProduction ? 'Otomatis (75%)' : '<span class="neg">Belum ada</span>')
      + row('Koneksi', g.grid.isConveyorLinked(e) ? 'Konveyor ke gudang (instan)' : g.grid.isConnected(e) ? 'Jalan ke gudang' : '<span class="neg">Tidak terhubung</span>')
      + btn(e.active === false ? 'Jalankan produksi' : 'Hentikan produksi', 'toggle', e.id, '', { cls: 'sm' });
  } else if (isMachine(e.type)) {
    const bt = Object.values(e.buffer || {}).reduce((a, n) => a + n, 0);
    body += row('Status', MACHINE_STATUS[e.status] || 'Siap') + row('Ketahanan', `${Math.round(e.durability)}%`) + bar(e.durability, e.durability < 25 ? 'bad' : '')
      + row('Jangkauan', `${d.radius} tile · ${g.automation.fieldsInRange(e).length} lahan`);
    if (e.type === 'auto_harvester') body += row('Buffer', `${bt}/40 ${Object.entries(e.buffer || {}).map(([id, n]) => `${n}${ITEMS[id].icon}`).join(' ')}`) + row('Akses jalan', g.grid.hasRoadAccess(e) ? 'Ya (truk bisa mengangkut)' : 'Tidak');
    if (e.type === 'auto_planter') body += `<div class="sub">Tanaman paksa <small>(kosong = ikuti rencana lahan)</small></div><div class="chips">${btn('Ikuti lahan', 'mcrop', e.id, 'none', { cls: 'sm ' + (!e.cropChoice ? 'on' : '') })}${CROP_LIST.filter((id) => g.crops.isUnlocked(id)).map((id) => btn(ITEMS[id].icon, 'mcrop', e.id, id, { cls: 'sm ' + (e.cropChoice === id ? 'on' : ''), title: CROPS[id].name })).join('')}</div>`;
    body += `<div class="row">${btn(e.enabled === false ? 'Nyalakan' : 'Matikan', 'toggle', e.id, '', { cls: 'sm' })}${e.durability < 100 ? btn(`Perbaiki (${formatMoney(g.automation.repairCost(e))})`, 'repair', e.id, '', { cls: 'sm primary' }) : ''}</div>`;
  } else if (isStorage(e.type)) {
    body += row('Kapasitas bangunan ini', Math.floor(d.capacity * g.mods().storageMult)) + row('Total gudang', `${g.inventory.used()}/${g.inventory.capacity()}`) + bar(g.inventory.used() / Math.max(1, g.inventory.capacity()) * 100)
      + btn('Buka Gudang', 'panel', 'inventory', '', { cls: 'sm' });
  } else if (e.type === 'worker_house') {
    body += row('Kapasitas', '3 pekerja') + row('Total pekerja', `${g.state.workers.length}/${g.workers.housing()}`) + row('Bonus dekorasi', `+${Math.round(g.automation.decorBonus * 100)}%`) + btn('Kelola pekerja', 'panel', 'workers', '', { cls: 'sm' });
  } else if (e.type === 'research_lab') {
    const cr = g.state.currentResearch;
    body += cr ? row('Meriset', esc(RESEARCH[cr.id].name)) + bar(cr.progress / cr.total * 100) : '<p class="note">Tidak ada riset berjalan.</p>';
    body += btn('Buka Riset', 'panel', 'research', '', { cls: 'sm' });
  } else if (e.type === 'garage') {
    const tr = g.state.trucks.filter((t) => t.garageId === e.id);
    body += tr.map((t, i) => row(`🚚 Truk ${i + 1}`, esc(t.msg || ''))).join('') + row('Akses jalan', g.grid.hasRoadAccess(e) ? 'Ya' : '<span class="neg">Tidak</span>');
  } else if (e.type === 'water_tower') {
    body += row('Jangkauan', `${d.radius} tile`) + row('Sprinkler aktif', g.automation.activeSprinklers);
  } else if (e.type === 'sprinkler') {
    body += row('Air', e.enabled === false ? '<span class="neg">Mati</span>' : e.powered ? '💧 Aktif' : '<span class="neg">Tidak ada Menara Air dalam radius 7</span>') + row('Jangkauan', `${g.mods().sprinklerRadius} tile`) + row('Lahan tersiram', g.automation.fieldsInRange ? `${Object.values(g.state.entities).filter((f) => f.type === 'field' && g.automation.dist(f, e) <= g.mods().sprinklerRadius).length}` : '-') + row('Perawatan', 'F$ 0,3/mnt saat aktif')
      + btn(e.enabled === false ? '💧 Nyalakan' : 'Matikan', 'toggle', e.id, '', { cls: 'sm ' + (e.enabled === false ? 'primary' : '') });
  } else if (e.type === 'road' || e.type === 'conveyor') {
    body += row('Jaringan', g.grid.storageComps.has(g.grid.netComp[e.z * 36 + e.x]) ? 'Terhubung ke gudang' : 'Belum terhubung ke gudang');
  } else body += `<p class="note">${esc(d.desc || '')}</p>`;

  return `<div class="insp-head"><b>${esc(d.name)}</b><button class="x" data-act="deselect" aria-label="Tutup">✕</button></div>${body}${common}`;
}

function managerHtml(ui, g) {
  const m = g.state.manager; const near = m.action ? null : g.manager.nearby();
  const sup = g.state.workers.filter((w) => g.manager.isSupervising(w)).length;
  const act = m.action ? `${ACTION_LABEL[m.action.kind]} (${Math.round((1 - m.action.timer / m.action.total) * 100)}%)` : m.moving ? (m.running ? 'Berlari' : 'Berjalan') : 'Siaga';
  return `<div class="insp-head"><b>🧑‍🌾 Farm Manager</b><button class="x" data-act="deselect" aria-label="Tutup">✕</button></div>
    ${row('Aktivitas', esc(act))}${row('Lokasi', esc(g.world.locationName(m.x, m.z)))}${row('Bawaan', `${cargoTotal(g.manager.carrier())}/${g.manager.carrierCap()} ${Object.entries(g.manager.carrier()).filter(([, n]) => n > 0).map(([id, n]) => `${n}${ITEMS[id].icon}`).join(' ')}`)}${m.vehicleId ? row('Kendaraan', esc(VEHICLES[g.vehicles.get(m.vehicleId).type].name)) : ''}
    ${row('Mengawasi', `${sup} pekerja (radius ${SUPERVISE_RADIUS}, +15%)`)}${row('Jarak ditempuh', `${Math.round(g.state.stats.managerDistance || 0)} tile`)}
    ${row('Tanaman default', `${ITEMS[m.plantCrop]?.icon || ''} ${CROPS[m.plantCrop]?.name || '-'}`)}
    <p class="note">WASD berjalan · Shift berlari · klik kanan / ketuk ganda tanah = jalan ke sana · F = aksi terdekat. Manajer bisa memanen (+10%), menanam, menyiram (+25% tumbuh), memperbaiki mesin (biaya 50%), dan mengangkut hasil pabrik ke gudang.</p>
    <div class="row wrap">${btn(near ? `✋ ${esc(near.label)}` : 'Tidak ada aksi di dekat', 'mgrAct', '', '', { cls: 'sm primary', disabled: !near })}${btn(ui.app.sm.cameraCtl.follow ? 'Kamera bebas' : 'Kamera ikuti', 'follow', '', '', { cls: 'sm' })}${btn('🎒 Bawaan', 'mgrBag', '', '', { cls: 'sm' })}${m.vehicleId ? btn('Turun', 'mgrExit', '', '', { cls: 'sm' }) : ''}</div>`;
}

function npcHtml(ui, g, v) {
  if (!v) return '';
  const vs = g.villagers; const req = vs.requestOf(v.id);
  return `<div class="insp-head"><b>🧑 ${esc(v.name)}</b><button class="x" data-act="deselect" aria-label="Tutup">✕</button></div>
    ${row('Peran', VILLAGER_ROLES[v.role])}${row('Aktivitas', esc(vs.activityLabel(v)))}${row('Lokasi', esc(v.hidden ? 'Di rumah' : g.world.locationName(v.x, v.z)))}
    ${req ? `<p class="goodbox">❗ Butuh ${req.qty} ${ITEMS[req.item].icon} ${ITEMS[req.item].name} · hadiah ${formatMoney(req.reward)}</p>` : ''}
    <div class="row wrap">${v.hidden ? '' : btn('🧭 Datangi', 'gotoNpc', v.id, '', { cls: 'sm primary' })}${vs.isNear(v) ? btn('💬 Bicara', 'talk', v.id, '', { cls: 'sm' }) : ''}</div>`;
}

function stallHtml(ui, g, st) {
  if (!st) return '';
  const mk = g.market; const ids = Object.keys(ITEMS).filter((id) => mk.stallAccepts(st, id) && (g.isItemAvailable(id) || g.manager.carriedCount(id)));
  return `<div class="insp-head"><b>🏪 ${esc(st.name.split(' (')[0])}</b><button class="x" data-act="deselect" aria-label="Tutup">✕</button></div>
    ${row('Status', mk.stallOpen(st) ? '<span class="pos">Buka</span>' : '<span class="neg">Tutup</span>')}${row('Pedagang', esc(st.merchant))}
    <div class="chips">${ids.map((id) => `<span class="tag">${ITEMS[id].icon} ${formatMoney(mk.stallPrice(st, id))}</span>`).join('') || '<small>Belum ada barang yang bisa dijual di sini</small>'}</div>
    <div class="row wrap">${btn('🧭 Pergi ke kios', 'gotoStall', st.id, '', { cls: 'sm primary' })}${btn('Buka kios', 'openStall', st.id, '', { cls: 'sm' })}</div>`;
}

function vehicleHtml(ui, g, v) {
  if (!v) return '';
  const d = VEHICLES[v.type]; const drv = v.driver === 'manager' ? 'Manajer' : typeof v.driver === 'number' ? (g.workers.get(v.driver)?.name || '-') : 'Tidak ada';
  return `<div class="insp-head"><b>${v.type === 'pickup' ? '🛻' : v.type === 'tractor' ? '🚜' : '🚚'} ${esc(d.name)}</b><button class="x" data-act="deselect" aria-label="Tutup">✕</button></div>
    ${row('Muatan', `${cargoTotal(v.cargo)}/${d.cap} ${Object.entries(v.cargo).map(([id, n]) => `${n}${ITEMS[id].icon}`).join(' ')}`)}${bar(cargoTotal(v.cargo) / d.cap * 100)}
    ${row('Pengemudi', esc(drv))}${row('Lokasi', esc(g.world.locationName(v.x, v.z)))}${v.type === 'delivery' ? row('Status', esc(v.msg || '')) + row('Perjalanan', `${v.trips} · ${formatMoney(v.earned)}`) : ''}
    <p class="note">${esc(d.desc)}</p>
    <div class="row wrap">${d.drivable && !v.driver ? btn('🧭 Datangi & naik', 'gotoVehicle', v.id, '', { cls: 'sm primary' }) : ''}${btn('Kendaraan', 'panel', 'vehicles', '', { cls: 'sm' })}</div>`;
}

function workerHtml(ui, g, w) {
  if (!w) return '';
  const areas = [[-1, 'Semua']].concat(g.state.unlockedChunks.map((i) => [i, REGIONS[i].name]));
  const lvl = w.level || 1; const next = LEVEL_XP[lvl + 1];
  const xpBar = lvl >= WORKER_MAX_LEVEL ? bar(100) : bar(((w.xp || 0) - LEVEL_XP[lvl]) / (next - LEVEL_XP[lvl]) * 100);
  const look = w.look ? `${BUILDS[w.look.build].name} · ${OUTFITS[w.task]?.name || ''}` : '';
  const sup = g.workers.supervised(w);
  return `<div class="insp-head"><b>👷 ${esc(w.name)}</b><button class="x" data-act="deselect" aria-label="Tutup">✕</button></div>
    ${row('Status', esc(w.msg || ''))}${row('Level', `${lvl} · ${LEVEL_TITLES[lvl]}`)}${xpBar}
    ${row('Efisiensi', `${Math.round(g.workers.efficiency(w) * 100)}%${sup ? ' <span class="pos">(diawasi Manajer)</span>' : ''}`)}
    ${row('Pekerjaan selesai', w.jobs || 0)}${row('Membawa', w.carry ? `${w.carry.qty} ${ITEMS[w.carry.item].name}` : '-')}${row('Penampilan', esc(look))}
    <div class="sub">Tugas</div><div class="seg">${Object.entries(TASKS).map(([k, t]) => `<button class="${w.task === k ? 'on' : ''}" data-act="wtask" data-a="${w.id}" data-b="${k}" title="${esc(t.desc)}">${t.name}</button>`).join('')}</div>
    ${w.task === 'farm' ? `<div class="sub">Prioritas</div><div class="seg"><button class="${w.priority === 'harvest' ? 'on' : ''}" data-act="wprio" data-a="${w.id}" data-b="harvest">Panen dulu</button><button class="${w.priority === 'plant' ? 'on' : ''}" data-act="wprio" data-a="${w.id}" data-b="plant">Tanam dulu</button></div>` : ''}
    <div class="sub">Area kerja</div><div class="seg wrap">${areas.map(([i, n]) => `<button class="${w.area === i ? 'on' : ''}" data-act="warea" data-a="${w.id}" data-b="${i}">${esc(n)}</button>`).join('')}</div>
    <div class="row wrap">${lvl < WORKER_MAX_LEVEL ? btn(`Latih (${formatMoney(trainCost(lvl))})`, 'train', w.id, '', { cls: 'sm primary' }) : ''}${btn('Berhentikan', 'fire', w.id, '', { cls: 'sm danger' })}</div>`;
}
