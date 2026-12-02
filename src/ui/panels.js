import { formatMoney, formatDuration, escapeHtml as esc } from '../core/utils.js';
import { BUILDINGS, CATEGORIES, isProduction } from '../data/buildings.js';
import { ITEMS } from '../data/items.js';
import { CROPS, CROP_LIST } from '../data/crops.js';
import { RESEARCH, RESEARCH_LIST } from '../data/research.js';
import { REGIONS } from '../data/regions.js';
import { GOALS, STAGES, PHASES } from '../data/goals.js';
import { TASKS } from '../systems/WorkerSystem.js';
import { FACTORY_STATUS } from '../systems/ProductionSystem.js';
import { WORKER_HIRE_COST, WORKER_WAGE_PER_MIN, WORKER_MAX_LEVEL } from '../core/constants.js';
import { LEVEL_TITLES, trainCost, BUILDS } from '../data/characters.js';

import { btn, tabs, bar } from './helpers.js';
import { STALLS } from '../data/town.js';
import { PHASE_ICON } from '../core/clock.js';
import { WORLD_PANELS } from './panels_world.js';
export { btn };
const recipeText = (r) => `${Object.entries(r.in).map(([id, n]) => `${n} ${ITEMS[id].icon} ${ITEMS[id].name}`).join(' + ')} → ${Object.entries(r.out).map(([id, n]) => `${n} ${ITEMS[id].icon} ${ITEMS[id].name}`).join(', ')}`;
const sec = (ms) => formatDuration(ms);

export const PANELS = {
  // ---------------- BANGUN ----------------
  build: {
    title: 'Bangun',
    render(ui, g) {
      const [t, cur] = tabs(ui, CATEGORIES.map((c) => [c.id, c.name]), 'farm');
      const items = Object.entries(BUILDINGS).filter(([, d]) => d.cat === cur);
      return t + `<div class="cards">${items.map(([type, d]) => {
        const unlocked = g.isBuildingUnlocked(type);
        const reason = g.state.level < d.level ? `Level ${d.level}` : d.unlock && !g.research.has(d.unlock) ? `Riset: ${RESEARCH[d.unlock].name}` : '';
        const cost = g.buildCost(type); const afford = g.economy.canAfford(cost);
        const desc = d.recipe ? `${recipeText(d.recipe)} · ${d.recipe.time} dtk` : d.desc;
        return `<div class="card ${unlocked ? '' : 'locked'}">
          <div class="card-head"><b>${esc(d.name)}</b><span class="price ${afford ? '' : 'neg'}">${formatMoney(cost)}</span></div>
          <div class="card-sub">${d.w}×${d.h} tile · ${esc(desc)}${d.upkeep ? ` · <span class="neg">perawatan ${formatMoney(d.upkeep)}/mnt</span>` : ''}${!afford && unlocked ? ` · <b>kurang ${formatMoney(cost - g.state.money)}</b>` : ''}</div>
          ${unlocked ? btn('Pilih & taruh', 'buildType', type, '', { cls: 'primary', disabled: !afford }) : `<div class="lock">🔒 ${esc(reason)}</div>`}
        </div>`;
      }).join('')}</div><p class="note">Tip: seret untuk membangun Jalan, Konveyor, Pagar, atau Lahan berderet. Tahan Shift agar tetap di mode bangun.</p>`;
    },
  },

  // ---------------- TANAM ----------------
  plant: {
    title: 'Tanam',
    render(ui, g) {
      const s = g.state;
      return `<p class="note">Pilih tanaman, lalu klik/seret di lahan kosong. Bibit diambil dari lumbung; jika habis dan "beli otomatis" aktif, bibit dibeli saat menanam.</p>
      <div class="cards">${CROP_LIST.map((id) => {
        const c = CROPS[id]; const unlocked = g.crops.isUnlocked(id);
        return `<div class="card ${unlocked ? '' : 'locked'}">
          <div class="card-head"><b>${ITEMS[id].icon} ${c.name}</b><span>${c.growMin} mnt</span></div>
          <div class="card-sub">Bibit ${formatMoney(c.seedPrice)} · hasil ±${c.yield} × ${formatMoney(g.market.price(id))} · stok bibit ${s.seeds[id] || 0}<br>${esc(c.note)}</div>
          ${unlocked ? btn('Tanam ini', 'plantCrop', id, '', { cls: 'primary' }) : `<div class="lock">🔒 Riset: ${esc(RESEARCH[c.unlock].name)}</div>`}
        </div>`;
      }).join('')}</div>`;
    },
  },

  // ---------------- GUDANG ----------------
  inventory: {
    title: 'Gudang',
    render(ui, g) {
      const s = g.state; const cap = g.inventory.capacity(), used = g.inventory.used();
      const rows = Object.entries(s.inventory).filter(([id, n]) => n > 0 && ITEMS[id].category !== 'supply');
      const seeds = Object.entries(s.seeds).filter(([, n]) => n > 0);
      return `<div class="stat-row"><span>Kapasitas</span><b>${used}/${cap}</b></div>${bar(cap ? used / cap * 100 : 100, used >= cap ? 'bad' : '')}
        ${used >= cap ? '<p class="warnbox">Gudang penuh! Panen dan produksi tertahan. Jual barang atau bangun gudang baru.</p>' : ''}
        <h4>Hasil panen & produk</h4>
        ${rows.length ? `<table class="tbl">${rows.map(([id, n]) => `<tr><td>${ITEMS[id].icon} ${ITEMS[id].name}</td><td class="num">${n}</td><td class="num">${formatMoney(g.market.price(id))}</td><td>${btn('Jual', 'sell', id, 'all', { cls: 'sm' })}</td></tr>`).join('')}</table>` : '<p class="empty">Gudang kosong. Panen lahan untuk mengisinya.</p>'}
        <h4>Lumbung bibit & pupuk <small>(tidak memakai kapasitas)</small></h4>
        <table class="tbl">${seeds.map(([id, n]) => `<tr><td>${ITEMS[id].icon} Bibit ${CROPS[id].name}</td><td class="num">${n}</td></tr>`).join('')}
        <tr><td>${ITEMS.fertilizer.icon} Pupuk</td><td class="num">${g.inventory.count('fertilizer')}</td></tr></table>
        <h4>Kebijakan</h4>
        <label class="toggle"><input type="checkbox" ${s.policy.autoBuySeeds ? 'checked' : ''} data-act="policy" data-a="autoBuySeeds"> Beli bibit otomatis saat stok habis</label>
        <label class="toggle"><input type="checkbox" ${s.policy.useFertilizer ? 'checked' : ''} data-act="policy" data-a="useFertilizer"> Gunakan pupuk saat menanam (jika ada)</label>`;
    },
  },

  // ---------------- PASAR ----------------
  market: {
    title: 'Pasar',
    render(ui, g) {
      const [t, cur] = tabs(ui, [['board', 'Papan harga'], ['sell', 'Jual ke pengepul'], ['buy', 'Beli bibit']], 'board');
      const m = g.state.market; const mk = g.market;
      const trend = m.trend ? `<p class="goodbox">📈 Tren: ${ITEMS[m.trend.item].name} dicari pembeli (+30%) selama ${sec(m.trend.until - g.state.simTime)}</p>` : '';
      if (cur === 'board') {
        const c = g.clock(); const peak = mk.isPeak();
        const best = mk.bestCrops().slice(0, 3);
        const groups = ['Sayuran', 'Biji-bijian', 'Buah', 'Olahan'];
        const arrow = (id) => { const d = mk.trendDir(id); return d > 0 ? '<span class="pos">▲</span>' : d < 0 ? '<span class="neg">▼</span>' : '<span class="muted">•</span>'; };
        const bestStall = (id) => Math.max(...STALLS.filter((s) => mk.stallAccepts(s, id)).map((s) => mk.stallPrice(s, id)));
        return t + trend + `<div class="marketbar"><span>${PHASE_ICON[c.phase]} ${c.label} · ${peak ? '<b class="pos">Pasar ramai: harga kios +5%</b>' : c.phase === 'malam' ? 'Kios tutup, Grosir buka 24 jam' : 'Pasar buka 06:00–19:00'}</span>${btn('🧭 Pergi ke Pasar Desa', 'gotoPlace', 'market', '', { cls: 'sm primary' })}</div>
        <p class="note">Harga terbaik ada di <b>kios Pasar Desa</b> (bawa barang dengan Manajer atau kendaraan). Pengepul membeli dari gudang tanpa perlu ke pasar, tetapi hanya 85% harga pasar.</p>
        ${best.length ? `<h4>Paling menguntungkan ditanam</h4><div class="chips">${best.map((b) => `<span class="tag good">${ITEMS[b.id].icon} ${CROPS[b.id].name} ±${formatMoney(b.profit)}/mnt per lahan</span>`).join('')}</div>` : ''}
        ${groups.map((grp) => { const ids = Object.keys(ITEMS).filter((id) => ITEMS[id].category !== 'supply' && mk.category(id) === grp && (g.isItemAvailable(id) || g.inventory.count(id) > 0)); if (!ids.length) return '';
          return `<h4>${grp}</h4><table class="tbl"><tr><th>Barang</th><th>Kios</th><th>Pengepul</th><th>Tren</th><th>Permintaan</th><th>Stok pasar</th></tr>${ids.map((id) => { const dl = mk.demandLabel(id); const sl = mk.supplyLabel(id);
            return `<tr><td>${ITEMS[id].icon} ${ITEMS[id].name}</td><td class="num"><b>${formatMoney(bestStall(id))}</b></td><td class="num">${formatMoney(mk.remotePrice(id))}</td><td class="num">${arrow(id)}</td><td><span class="tag ${dl === 'Tinggi' ? 'good' : dl === 'Rendah' ? 'bad' : ''}">${dl}</span></td><td><span class="tag ${sl === 'Langka' ? 'good' : sl === 'Melimpah' ? 'bad' : ''}">${sl}</span></td></tr>`; }).join('')}</table>`; }).join('')}
        <p class="note">Harga berubah tiap ±2 menit dalam batas wajar (70%–135% harga dasar). Menjual banyak sekaligus membuat stok pasar melimpah dan harga turun sementara, lalu pulih perlahan.</p>`;
      }
      if (cur === 'sell') {
        const items = Object.keys(ITEMS).filter((id) => ITEMS[id].category !== 'supply');
        return t + trend + `<p class="note">Pengepul mengambil barang langsung dari gudang dengan harga <b>85%</b>. Untuk harga penuh, jual di kios Pasar Desa.</p><div class="row gap">${btn('Jual semua hasil panen', 'sellAll', 'crops', '', { cls: 'sm' })}${btn('Jual semua barang', 'sellAll', 'all', '', { cls: 'sm' })}</div>
        <table class="tbl"><tr><th>Barang</th><th>Stok</th><th>Harga</th><th>Permintaan</th><th></th></tr>
        ${items.map((id) => { const n = g.inventory.count(id); const avail = g.isItemAvailable(id) || n > 0; if (!avail) return ''; const dl = mk.demandLabel(id);
          return `<tr><td>${ITEMS[id].icon} ${ITEMS[id].name}</td><td class="num">${n}</td><td class="num">${formatMoney(mk.remotePrice(id))}</td><td><span class="tag ${dl === 'Tinggi' ? 'good' : dl === 'Rendah' ? 'bad' : ''}">${dl}</span></td>
          <td class="nowrap">${btn('1', 'sell', id, '1', { cls: 'sm', disabled: n < 1 })}${btn('10', 'sell', id, '10', { cls: 'sm', disabled: n < 10 })}${btn('Semua', 'sell', id, 'all', { cls: 'sm', disabled: n < 1 })}</td></tr>`; }).join('')}</table>`;
      }
      return t + `<p class="note">Beli 20 atau lebih untuk diskon 15%.</p><table class="tbl">
        ${CROP_LIST.filter((id) => g.crops.isUnlocked(id)).map((id) => `<tr><td>${ITEMS[id].icon} ${CROPS[id].name}<br><small>stok ${g.state.seeds[id] || 0}</small></td>
          <td class="nowrap">${btn(`5 · ${formatMoney(mk.seedCost(id, 5))}`, 'buySeeds', id, '5', { cls: 'sm' })}${btn(`20 · ${formatMoney(mk.seedCost(id, 20))}`, 'buySeeds', id, '20', { cls: 'sm' })}</td></tr>`).join('')}
        <tr><td>${ITEMS.fertilizer.icon} Pupuk<br><small>stok ${g.inventory.count('fertilizer')}</small></td><td class="nowrap">${btn(`5 · ${formatMoney(75)}`, 'buyFert', '', '5', { cls: 'sm' })}${btn(`20 · ${formatMoney(300)}`, 'buyFert', '', '20', { cls: 'sm' })}</td></tr></table>`;
    },
  },

  // ---------------- PEKERJA ----------------
  workers: {
    title: 'Pekerja',
    render(ui, g) {
      const s = g.state; const cap = g.workers.housing();
      const head = `<div class="stat-row"><span>Pekerja</span><b>${s.workers.length}/${cap} tempat tinggal</b></div>
        <div class="stat-row"><span>Gaji</span><b>${formatMoney(WORKER_WAGE_PER_MIN)}/mnt per orang</b></div>
        <div class="stat-row"><span>Bonus dekorasi</span><b>+${Math.round(g.automation.decorBonus * 100)}%</b></div>
        ${btn(`Rekrut pekerja (${formatMoney(WORKER_HIRE_COST)})`, 'hire', '', '', { cls: 'primary', disabled: s.workers.length >= cap })}
        ${cap === 0 ? `<p class="warnbox">🔒 Sistem pekerja terbuka di <b>level 4</b> setelah membangun <b>Rumah Pekerja</b> (${formatMoney(BUILDINGS.worker_house.cost)}): 🏗️ Bangun → Infrastruktur → Rumah Pekerja. Level kamu sekarang ${s.level}.</p>` : ''}`;
      const areas = [[-1, 'Semua']].concat(s.unlockedChunks.map((i) => [i, REGIONS[i].name]));
      return head + s.workers.map((w) => `<div class="card worker">
        <div class="card-head"><b data-act="selWorker" data-a="${w.id}" class="link">👷 ${esc(w.name)}</b><span>Lv ${w.level || 1} ${LEVEL_TITLES[w.level || 1]} · ${Math.round(g.workers.efficiency(w) * 100)}%</span></div>
        <div class="card-sub">${esc(w.msg || '')}${w.carry ? ` · membawa ${w.carry.qty} ${ITEMS[w.carry.item].name}` : ''}${g.workers.supervised(w) ? ' · <span class="pos">diawasi Manajer</span>' : ''}</div>
        <div class="card-sub">Tubuh ${w.look ? BUILDS[w.look.build].name.toLowerCase() : '-'} · ${w.jobs || 0} pekerjaan selesai · XP ${w.xp || 0}</div>
        <div class="seg">${Object.entries(TASKS).map(([k, t]) => { const u = g.workers.taskUnlock(k); return `<button class="${w.task === k ? 'on' : ''} ${u.ok ? '' : 'lockd'}" data-act="wtask" data-a="${w.id}" data-b="${k}" title="${esc(u.ok ? t.desc : '🔒 ' + u.msg)}">${u.ok ? '' : '🔒'}${t.name}</button>`; }).join('')}</div>
        ${w.task === 'farm' ? `<div class="seg small"><span>Prioritas:</span><button class="${w.priority === 'harvest' ? 'on' : ''}" data-act="wprio" data-a="${w.id}" data-b="harvest">Panen dulu</button><button class="${w.priority === 'plant' ? 'on' : ''}" data-act="wprio" data-a="${w.id}" data-b="plant">Tanam dulu</button></div>` : ''}
        <div class="seg small"><span>Area:</span>${areas.map(([i, n]) => `<button class="${w.area === i ? 'on' : ''}" data-act="warea" data-a="${w.id}" data-b="${i}">${esc(n)}</button>`).join('')}</div>
        <div class="row end">${(w.level || 1) < WORKER_MAX_LEVEL ? btn(`Latih ${formatMoney(trainCost(w.level || 1))}`, 'train', w.id, '', { cls: 'sm' }) : ''}${btn('Berhentikan', 'fire', w.id, '', { cls: 'sm danger' })}</div>
      </div>`).join('') + `<p class="note">Tani: menanam sesuai "Tanaman rencana", memanen, membawa hasil ke gudang, dan menyiram lahan tanpa sprinkler. Angkut: memindahkan hasil pabrik/mesin ke gudang. Operator: bekerja di pabrik. Montir: memperbaiki mesin otomatis. Pekerja mendapat XP dari setiap pekerjaan (maks. level 5, +6% efisiensi per level) dan bekerja 15% lebih cepat bila diawasi Farm Manager.</p>`;
    },
  },

  // ---------------- PRODUKSI ----------------
  production: {
    title: 'Produksi & Mesin',
    render(ui, g) {
      const ents = Object.values(g.state.entities);
      const fac = ents.filter((e) => isProduction(e.type));
      const mac = ents.filter((e) => e.type === 'auto_planter' || e.type === 'auto_harvester');
      const tr = g.state.trucks;
      const facHtml = fac.length ? fac.map((e) => {
        const d = BUILDINGS[e.type]; const r = d.recipe; const buf = Object.values(e.outBuf || {}).reduce((a, n) => a + n, 0);
        return `<div class="card"><div class="card-head"><b class="link" data-act="focus" data-a="${e.id}">${esc(d.name)}</b><span class="tag ${e.status === 'running' ? 'good' : 'bad'}">${FACTORY_STATUS[e.status] || 'Siap'}</span></div>
          <div class="card-sub">${recipeText(r)}</div>${bar(e.running ? e.progress / e.cycle * 100 : 0)}
          <div class="card-sub">Buffer ${buf}/20 · Operator: ${e.operatorId ? esc(g.workers.get(e.operatorId)?.name || '-') : g.mods().autoProduction ? 'otomatis (75%)' : 'belum ada'} · ${g.grid.isConveyorLinked(e) ? 'Konveyor ✓' : g.grid.isConnected(e) ? 'Jalan ✓' : 'Tidak terhubung ✗'}</div>
          <div class="row">${btn(e.active === false ? 'Jalankan' : 'Hentikan', 'toggle', e.id, '', { cls: 'sm' })}</div></div>`;
      }).join('') : '<p class="empty">Belum ada pabrik. Buka riset pengolahan lalu bangun pabrik dari menu Bangun → Pabrik.</p>';
      const macHtml = mac.length ? mac.map((m) => `<div class="card"><div class="card-head"><b class="link" data-act="focus" data-a="${m.id}">${esc(BUILDINGS[m.type].name)}</b><span>${Math.round(m.durability)}%</span></div>${bar(m.durability, m.durability < 25 ? 'bad' : '')}
        <div class="card-sub">${esc(({ working: 'Bekerja', waiting: 'Menunggu', off: 'Mati', broken: 'Rusak', no_fields: 'Tanpa lahan', no_seed: 'Bibit habis', buffer_full: 'Buffer penuh' })[m.status] || 'Siap')}</div>
        <div class="row">${btn(m.enabled === false ? 'Nyalakan' : 'Matikan', 'toggle', m.id, '', { cls: 'sm' })}${m.durability < 100 ? btn(`Perbaiki ${formatMoney(g.automation.repairCost(m))}`, 'repair', m.id, '', { cls: 'sm' }) : ''}</div></div>`).join('') : '<p class="empty">Belum ada mesin otomatis.</p>';
      const trHtml = tr.length ? `<table class="tbl">${tr.map((t, i) => `<tr><td>🚚 Truk ${i + 1}</td><td>${esc(t.msg || '')}</td><td>${t.cargo ? Object.entries(t.cargo).map(([id, n]) => `${n} ${ITEMS[id].icon}`).join(' ') : '-'}</td></tr>`).join('')}</table>` : '<p class="empty">Belum ada truk. Riset Armada Truk lalu bangun Garasi Truk.</p>';
      return `<h4>Pabrik</h4>${facHtml}<h4>Mesin otomatis</h4>${macHtml}<h4>Truk</h4>${trHtml}`;
    },
  },

  // ---------------- RISET ----------------
  research: {
    title: 'Riset',
    render(ui, g) {
      const s = g.state; const cr = s.currentResearch;
      const head = g.research.labs() === 0 ? `<p class="warnbox">🔒 Riset belum bisa dimulai: kamu belum punya <b>Kantor Riset</b>. ${s.level < BUILDINGS.research_lab.level ? `Capai <b>level ${BUILDINGS.research_lab.level}</b> dulu (sekarang ${s.level}), lalu ` : ''}buka 🏗️ Bangun → Infrastruktur → Kantor Riset (${formatMoney(BUILDINGS.research_lab.cost)}) dan taruh di lahan kosong.</p><button class="btn sm primary" data-act="tool" data-a="build">🏗️ Buka menu Bangun</button>` : '';
      const cur = cr ? `<div class="card on"><div class="card-head"><b>Sedang diriset: ${esc(RESEARCH[cr.id].name)}</b><span>${sec((cr.total - cr.progress) / Math.max(1, s.speed) / (1 + 0.25 * (g.research.labs() - 1)))}</span></div>${bar(cr.progress / cr.total * 100)}</div>` : '';
      const [t, tab] = tabs(ui, [['avail', 'Tersedia'], ['done', `Selesai (${s.researched.length})`]], 'avail');
      const list = RESEARCH_LIST.filter((id) => (tab === 'done') === g.research.has(id)).sort((a, b) => RESEARCH[a].level - RESEARCH[b].level);
      return head + cur + t + `<div class="cards">${list.map((id) => {
        const r = RESEARCH[id]; const c = g.research.check(id); const done = g.research.has(id);
        return `<div class="card ${done ? 'done' : c.ok ? '' : 'locked'}"><div class="card-head"><b>${esc(r.name)}</b><span>${done ? '✓' : formatMoney(r.cost)}</span></div>
          <div class="card-sub">${esc(r.desc)}${done ? '' : ` · ${r.time} dtk · level ${r.level}`}${r.req.length ? `<br><small>Butuh: ${r.req.map((q) => RESEARCH[q].name).join(', ')}</small>` : ''}</div>
          ${done ? '' : btn(c.ok ? 'Mulai riset' : esc(c.msg), 'research', id, '', { cls: c.ok ? 'primary' : '', disabled: !c.ok })}</div>`;
      }).join('')}</div>`;
    },
  },

  // ---------------- KONTRAK ----------------
  contracts: {
    title: 'Kontrak',
    render(ui, g) {
      const c = g.state.contracts; const now = g.state.simTime;
      const active = c.active.map((a) => {
        const have = g.inventory.count(a.item); const left = a.deadline - now;
        return `<div class="card ${a.challenge ? 'challenge' : ''}"><div class="card-head"><b>${a.challenge ? '🏆 ' : ''}${esc(a.client)}</b><span class="${left < 120000 ? 'neg' : ''}">⏱ ${sec(left / Math.max(1, g.state.speed))}</span></div>
          <div class="card-sub">Kirim ${a.qty} ${ITEMS[a.item].icon} ${ITEMS[a.item].name} · terkirim ${a.delivered}/${a.qty} · di gudang ${have}</div>${bar(a.delivered / a.qty * 100)}
          <div class="card-sub">Hadiah ${formatMoney(a.reward)} + ${a.xp} XP</div>
          <div class="row">${btn('Kirim dari gudang', 'cdeliver', a.id, '', { cls: 'primary sm', disabled: have < 1 })}${btn('Batalkan', 'cabandon', a.id, '', { cls: 'sm danger' })}</div></div>`;
      }).join('') || '<p class="empty">Belum ada kontrak aktif.</p>';
      const offers = c.offers.map((o) => `<div class="card ${o.challenge ? 'challenge' : ''}"><div class="card-head"><b>${o.challenge ? '🏆 Tantangan: ' : ''}${esc(o.client)}</b><span>${formatMoney(o.reward)}</span></div>
        <div class="card-sub">${o.qty} ${ITEMS[o.item].icon} ${ITEMS[o.item].name} dalam ${sec(o.duration)} · +${o.xp} XP · stok kamu ${g.inventory.count(o.item)}</div>
        ${btn('Terima kontrak', 'caccept', o.id, '', { cls: 'sm', disabled: c.active.length >= g.contracts.maxActive() })}</div>`).join('') || `<p class="empty">Penawaran baru datang dalam ${sec(c.nextOffer / Math.max(1, g.state.speed))}.</p>`;
      return `<div class="stat-row"><span>Reputasi</span><b>${'★'.repeat(Math.min(5, Math.ceil(c.reputation / 3)))}${'☆'.repeat(5 - Math.min(5, Math.ceil(c.reputation / 3)))} (${c.reputation})</b></div>
        <p class="note">Reputasi tinggi memberi hadiah kontrak lebih besar. Kontrak gagal: penalti 10% dan reputasi turun.</p>
        <h4>Aktif (${c.active.length}/${g.contracts.maxActive()})</h4>${active}<h4>Penawaran</h4>${offers}`;
    },
  },

  // ---------------- WILAYAH ----------------
  expansion: {
    title: 'Wilayah',
    render(ui, g) {
      const map = `<div class="regionmap">${REGIONS.map((r, i) => {
        const owned = g.expansion.isOwned(i); const c = g.expansion.check(i);
        return `<div class="region ${owned ? 'owned' : c.ok ? 'buyable' : ''}"><b>${esc(r.name)}</b><small>${owned ? 'Milikmu' : formatMoney(r.cost)}</small></div>`;
      }).join('')}</div>`;
      const list = REGIONS.map((r, i) => {
        const owned = g.expansion.isOwned(i); if (owned) return '';
        const c = g.expansion.check(i);
        return `<div class="card ${c.ok ? '' : 'locked'}"><div class="card-head"><b>${esc(r.name)}</b><span>${formatMoney(r.cost)}</span></div>
          <div class="card-sub">${esc(r.desc)} · level ${r.level}${r.corner ? ' · butuh Izin Wilayah' : ''}</div>
          ${btn(c.ok ? 'Beli wilayah' : esc(c.msg), 'region', i, '', { cls: c.ok ? 'primary' : '', disabled: !c.ok })}</div>`;
      }).join('');
      return map + list;
    },
  },

  // ---------------- EFISIENSI ----------------
  efficiency: {
    title: 'Laporan Efisiensi',
    render(ui, g) {
      const r = g.efficiency.report();
      const sum = g.economy.summary(5);
      const kinds = { sales: 'Pengepul', contracts: 'Kontrak', bonus: 'Bonus', refund: 'Pengembalian', construction: 'Pembangunan', seeds: 'Bibit', wages: 'Gaji', production: 'Produksi', research: 'Riset', maintenance: 'Perawatan', workers: 'Rekrut', expansion: 'Ekspansi', supplies: 'Pupuk', penalty: 'Penalti', market: 'Penjualan di kios', delivery: 'Truk Antar', requests: 'Permintaan warga', vehicles: 'Kendaraan' };
      const grade = r.total >= 85 ? 'A' : r.total >= 70 ? 'B' : r.total >= 55 ? 'C' : r.total >= 40 ? 'D' : 'E';
      return `<div class="score"><div class="grade g${grade}">${grade}</div><div><b>Skor efisiensi ${r.total}/100</b><br><small>Nilai perusahaan ${formatMoney(g.netWorth())}</small></div></div>
        ${r.items.map((it) => `<div class="eff"><div class="stat-row"><span>${esc(it.name)}</span><b>${it.score}</b></div>${bar(it.score, it.score < 50 ? 'bad' : it.score < 75 ? 'warn' : '')}
          <small>${esc(it.detail)}</small>${it.tip ? `<div class="tip">💡 ${esc(it.tip)}</div>` : ''}</div>`).join('')}
        <h4>Arus kas 5 menit terakhir</h4>
        <div class="stat-row"><span>Pendapatan</span><b class="pos">${formatMoney(sum.income)}</b></div>
        <div class="stat-row"><span>Biaya</span><b class="neg">${formatMoney(sum.expense)}</b></div>
        <div class="stat-row"><span>Biaya tetap sekarang</span><b class="neg">${formatMoney(Math.round((g.economy.upkeepPerMin() + g.state.workers.length * WORKER_WAGE_PER_MIN) * 10) / 10)}/mnt</b></div>
        <small class="note">Perawatan bangunan/mesin/kendaraan ${formatMoney(Math.round(g.economy.upkeepPerMin() * 10) / 10)}/mnt + gaji ${g.state.workers.length} pekerja.${g.economy.unpaid ? ' <b class="neg">Saldo tidak cukup: pabrik & mesin berhenti!</b>' : ''}</small>
        <table class="tbl">${Object.entries(sum.byKind).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td>${kinds[k] || k}</td><td class="num ${v >= 0 ? 'pos' : 'neg'}">${formatMoney(v)}</td></tr>`).join('')}</table>`;
    },
  },

  // ---------------- MISI ----------------
  goals: {
    title: 'Misi & Perkembangan',
    render(ui, g) {
      const s = g.state; const st = g.progression.computeStage();
      return `<h4>Tahap perusahaan</h4><ol class="stages">${STAGES.map((x, i) => `<li class="${i <= st ? 'done' : ''} ${i === st ? 'cur' : ''}">${esc(x.name)}</li>`).join('')}</ol>
        ${s.tutorial.active ? '<p class="note">Misi lanjutan dimulai setelah tutorial selesai (atau dilewati).</p>' : ''}
        ${Object.entries(PHASES).map(([ph, label]) => { const list = GOALS.map((x, i) => ({ x, i })).filter(({ x }) => x.phase === ph); return `<h4>${esc(label)}</h4><ol class="goals" start="${list[0].i + 1}">${list.map(({ x, i }) => {
          const cls = i < s.goalIndex ? 'done' : i === s.goalIndex ? 'cur' : 'locked';
          const steps = i === s.goalIndex && !s.tutorial.active ? `<ul class="g-steps">${g.progression.guide(x).map((st) => `<li class="${st.done ? 'done' : ''} ${st.tip ? 'tip' : ''}"><b>${st.done ? '✓' : st.tip ? '•' : '○'} ${esc(st.text)}</b>${st.where && !st.done ? `<small>📍 ${esc(st.where)}</small>` : ''}</li>`).join('')}</ul>` : '';
          return `<li class="${cls}"><b>${i > s.goalIndex ? '🔒 ' : ''}${esc(x.title)}</b><small>${esc(x.why)} · hadiah ${formatMoney(x.reward)}</small>${steps}</li>`;
        }).join('')}</ol>`; }).join('')}
        <h4>Statistik</h4>
        <table class="tbl"><tr><td>Total pendapatan</td><td class="num">${formatMoney(s.stats.earned)}</td></tr>
        <tr><td>Tanaman ditanam</td><td class="num">${s.stats.planted}</td></tr><tr><td>Unit dipanen</td><td class="num">${s.stats.harvested}</td></tr>
        <tr><td>Produk olahan</td><td class="num">${s.stats.produced}</td></tr><tr><td>Kontrak selesai</td><td class="num">${s.stats.contracts}</td></tr>
        <tr><td>Waktu bermain</td><td class="num">${formatDuration(s.playTimeMs)}</td></tr></table>`;
    },
  },
};
Object.assign(PANELS, WORLD_PANELS);
