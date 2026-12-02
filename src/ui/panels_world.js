import { formatMoney, formatDuration, escapeHtml as esc } from '../core/utils.js';
import { ITEMS } from '../data/items.js';
import { STALLS, MARKET_HOURS } from '../data/town.js';
import { VEHICLES } from '../data/vehicles.js';
import { RESEARCH } from '../data/research.js';
import { VILLAGER_ROLES } from '../data/names.js';
import { PHASE_ICON, PHASE_NAME } from '../core/clock.js';
import { cargoTotal } from '../systems/cargo.js';
import { btn, tabs, bar, row } from './helpers.js';

const cargoList = (c) => Object.entries(c).filter(([, n]) => n > 0).map(([id, n]) => `${n} ${ITEMS[id].icon}`).join(' ') || 'kosong';
const STATE_LABEL = { parked: 'Parkir', toWarehouse: 'Ke gudang', loading: 'Memuat', toMarket: 'Ke pasar', selling: 'Menjual', return: 'Kembali' };

// Panel dunia: kios pasar, gudang (muat/setor), kendaraan, dan desa
export const WORLD_PANELS = {
  // ---------------- KIOS PASAR ----------------
  stall: {
    title: 'Kios Pasar Desa',
    render(ui, g) {
      const st = STALLS.find((s) => s.id === ui.stallId) || STALLS[4];
      const mk = g.market; const mgr = g.manager;
      const dist = Math.hypot(st.front[0] - g.state.manager.x, st.front[1] - g.state.manager.z);
      const near = dist <= 3.2; const open = mk.stallOpen(st);
      const conts = mgr.containers(); const carried = (id) => conts.reduce((a, c) => a + (c[id] || 0), 0);
      const accepted = Object.keys(ITEMS).filter((id) => mk.stallAccepts(st, id));
      const have = accepted.filter((id) => carried(id) > 0);
      const head = `<div class="stall-head" style="border-color:${st.color}"><b>${esc(st.name)}</b><small>Pedagang: ${esc(st.merchant)} · ${st.hall ? 'buka 24 jam' : `buka ${MARKET_HOURS[0]}:00–${MARKET_HOURS[1]}:00`} · ${open ? '<span class="pos">BUKA</span>' : '<span class="neg">TUTUP</span>'}${mk.isPeak() ? ' · <span class="pos">ramai +5%</span>' : ''}</small></div>`;
      if (!near) return head + `<p class="warnbox">Manajer terlalu jauh dari kios ini (${dist.toFixed(0)} tile).</p>${btn('🧭 Pergi ke kios', 'gotoStall', st.id, '', { cls: 'primary' })}`;
      const bagInfo = `${row('Bawaan', `${cargoTotal(mgr.carrier())}/${mgr.carrierCap()} (${esc(mgr.carrierName())})`)}${conts.length > 1 ? row('Kendaraan diparkir dekat', `${conts.length - 1} (ikut dijual)`) : ''}`;
      const rows = have.map((id) => {
        const n = carried(id); const p = mk.stallPrice(st, id);
        return `<div class="sellrow"><div><b>${ITEMS[id].icon} ${ITEMS[id].name}</b><small>Bawa ${n} · ${formatMoney(p)}/unit${mk.stallFactor(st, id) > 1.001 ? ` <span class="pos">(+${Math.round((mk.stallFactor(st, id) - 1) * 100)}%)</span>` : ''}</small></div>
          <div class="qty"><button class="btn sm" data-act="qtyStep" data-a="q-${id}" data-b="-1">−</button><input id="q-${id}" type="number" inputmode="numeric" min="1" max="${n}" value="${n}" aria-label="Jumlah ${ITEMS[id].name}"><button class="btn sm" data-act="qtyStep" data-a="q-${id}" data-b="1">+</button></div>
          ${btn('Jual', 'stallSell', id, '', { cls: 'sm primary', disabled: !open })}</div>`;
      }).join('');
      const empty = `<p class="empty">Kamu tidak membawa barang yang dibeli kios ini.</p><p class="note">Kios ini membeli: ${accepted.filter((id) => g.isItemAvailable(id) || g.inventory.count(id)).map((id) => `${ITEMS[id].icon} ${ITEMS[id].name}`).join(', ') || '—'}. Ambil barang di gudang (dekati gudang lalu tekan F → Muat), lalu kembali ke sini.</p>`;
      return head + bagInfo + (have.length ? `<h4>Pilih barang & jumlah</h4>${rows}<div class="row">${btn('Jual semua yang diterima', 'stallSellAll', '', '', { cls: 'sm', disabled: !open })}</div>` : empty)
        + `<h4>Harga di kios ini</h4><div class="chips">${accepted.filter((id) => g.isItemAvailable(id) || carried(id)).map((id) => `<span class="tag">${ITEMS[id].icon} ${formatMoney(mk.stallPrice(st, id))}</span>`).join('')}</div>`;
    },
  },

  // ---------------- GUDANG: MUAT & SETOR ----------------
  storage: {
    title: 'Muat & Setor Barang',
    render(ui, g) {
      const mgr = g.manager; const c = mgr.carrier(); const near = mgr.nearStorage();
      const head = `${row('Bawaan', `${cargoTotal(c)}/${mgr.carrierCap()} · ${esc(mgr.carrierName())}`)}${bar(cargoTotal(c) / mgr.carrierCap() * 100)}${row('Gudang', `${g.inventory.used()}/${g.inventory.capacity()}`)}`;
      const bag = Object.entries(c).filter(([, n]) => n > 0);
      const bagHtml = bag.length ? `<table class="tbl">${bag.map(([id, n]) => `<tr><td>${ITEMS[id].icon} ${ITEMS[id].name}</td><td class="num">${n}</td><td>${btn('Setor', 'deposit', id, '', { cls: 'sm', disabled: !near })}</td></tr>`).join('')}</table>${btn('Setor semua ke gudang', 'depositAll', '', '', { cls: 'sm', disabled: !near })}` : '<p class="empty">Bawaan kosong.</p>';
      if (!near) return head + `<h4>Bawaan</h4>${bagHtml}<p class="warnbox">Dekati gudang untuk memuat atau menyetor barang.</p><div class="row wrap">${btn('🧭 Ke gudang', 'gotoPlace', 'warehouse', '', { cls: 'sm' })}${btn('🧭 Ke Pasar Desa', 'gotoPlace', 'market', '', { cls: 'sm primary' })}</div>`;
      const inv = Object.entries(g.state.inventory).filter(([id, n]) => n > 0 && ITEMS[id].category !== 'supply');
      const free = mgr.carrierFree();
      return head + `<h4>Muat dari gudang ${free ? `<small>(muat ${free} lagi)</small>` : '<small class="neg">(penuh)</small>'}</h4>`
        + (inv.length ? `<table class="tbl">${inv.map(([id, n]) => `<tr><td>${ITEMS[id].icon} ${ITEMS[id].name}</td><td class="num">${n}</td><td class="nowrap">${btn('5', 'load', id, '5', { cls: 'sm', disabled: !free })}${btn('Maks', 'load', id, 'max', { cls: 'sm primary', disabled: !free })}</td></tr>`).join('')}</table>` : '<p class="empty">Gudang kosong.</p>')
        + `<h4>Bawaan</h4>${bagHtml}<p class="note">Bawa barang ke kios Pasar Desa (jalan desa ke timur) untuk harga penuh. Truk Pikap memuat 60 unit, Traktor 40.</p>${btn('🧭 Pergi ke Pasar Desa', 'gotoPlace', 'market', '', { cls: 'sm primary' })}`;
    },
  },

  // ---------------- KENDARAAN ----------------
  vehicles: {
    title: 'Kendaraan',
    render(ui, g) {
      const [t, cur] = tabs(ui, [['own', `Milikmu (${g.state.vehicles.length})`], ['buy', 'Beli'], ['delivery', 'Aturan kirim']], g.state.vehicles.length ? 'own' : 'buy');
      if (cur === 'buy') {
        return t + `<p class="note">Kendaraan baru diparkir di samping gudang. Kamu juga bisa membeli langsung di Dealer Kendaraan di desa.</p><div class="cards">${Object.entries(VEHICLES).map(([type, d]) => {
          const c = g.vehicles.check(type); const own = g.vehicles.count(type);
          const reason = !c.ok ? c.msg : '';
          return `<div class="card ${c.ok ? '' : 'locked'}"><div class="card-head"><b>${type === 'pickup' ? '🛻' : type === 'tractor' ? '🚜' : '🚚'} ${esc(d.name)}</b><span class="price">${formatMoney(d.cost)}</span></div>
            <div class="card-sub">${esc(d.desc)}<br>Muatan ${d.cap} · Kecepatan jalan ${d.speedRoad} · dimiliki ${own}/${d.max} · level ${d.level}${d.research ? ` · riset ${RESEARCH[d.research].name}` : ''}</div>
            ${btn(c.ok ? 'Beli' : esc(reason), 'buyVehicle', type, '', { cls: c.ok ? 'primary sm' : 'sm', disabled: !c.ok })}</div>`;
        }).join('')}</div>`;
      }
      if (cur === 'delivery') {
        const p = g.state.delivery;
        const modes = [['crops', 'Hasil panen'], ['products', 'Produk olahan'], ['all', 'Semua barang'], ['custom', 'Pilih sendiri']];
        return t + `<p class="note">Truk Antar mengambil barang dari gudang sesuai aturan ini, menjualnya di dermaga Pasar Desa (95% harga pasar), lalu kembali. Butuh pekerja bertugas <b>Sopir</b>.</p>
          <div class="sub">Barang yang dikirim</div><div class="seg wrap">${modes.map(([k, n]) => `<button class="${p.mode === k ? 'on' : ''}" data-act="deliveryMode" data-a="${k}">${n}</button>`).join('')}</div>
          ${p.mode === 'custom' ? `<div class="chips">${Object.keys(ITEMS).filter((id) => ITEMS[id].category !== 'supply' && (g.isItemAvailable(id) || g.inventory.count(id))).map((id) => btn(`${ITEMS[id].icon} ${ITEMS[id].name}`, 'deliveryItem', id, '', { cls: 'sm ' + (p.items[id] ? 'on' : '') })).join('')}</div>` : ''}
          <div class="sub">Sisakan di gudang (untuk pabrik & kontrak)</div><div class="seg">${[0, 5, 10, 20, 40].map((k) => `<button class="${p.keep === k ? 'on' : ''}" data-act="deliveryKeep" data-a="${k}">${k} per barang</button>`).join('')}</div>
          ${row('Siap dikirim sekarang', `${Object.values(g.vehicles.sendable()).reduce((a, n) => a + n, 0)} unit`)}`;
      }
      if (!g.state.vehicles.length) return t + '<p class="empty">Belum punya kendaraan. Buka tab Beli.</p>';
      return t + g.state.vehicles.map((v) => {
        const d = VEHICLES[v.type]; const drv = v.driver === 'manager' ? 'Manajer' : typeof v.driver === 'number' ? (g.workers.get(v.driver)?.name || '-') : 'Tidak ada';
        return `<div class="card"><div class="card-head"><b class="link" data-act="selVehicle" data-a="${v.id}">${v.type === 'pickup' ? '🛻' : v.type === 'tractor' ? '🚜' : '🚚'} ${esc(d.name)}</b><span>${cargoTotal(v.cargo)}/${d.cap}</span></div>
          ${bar(cargoTotal(v.cargo) / d.cap * 100)}
          <div class="card-sub">Lokasi: ${esc(g.world.locationName(v.x, v.z))} · Pengemudi: ${esc(drv)}${v.type === 'delivery' ? ` · ${STATE_LABEL[v.state] || ''} · ${esc(v.msg || '')} · ${v.trips} perjalanan, ${formatMoney(v.earned)}` : ''}<br>Muatan: ${cargoList(v.cargo)}</div>
          <div class="row wrap">${d.drivable && !v.driver ? btn('🧭 Datangi', 'gotoVehicle', v.id, '', { cls: 'sm' }) : ''}${v.driver === 'manager' ? btn('Turun', 'mgrExit', '', '', { cls: 'sm' }) : ''}${btn('Jual (50%)', 'sellVehicle', v.id, '', { cls: 'sm danger' })}</div></div>`;
      }).join('');
    },
  },

  // ---------------- DESA ----------------
  village: {
    title: 'Desa Fieldverse',
    render(ui, g) {
      const [t, cur] = tabs(ui, [['requests', `Permintaan (${g.state.requests.list.length})`], ['people', 'Warga'], ['places', 'Tempat']], 'requests');
      const c = g.clock(); const vs = g.villagers; const now = g.state.simTime;
      const clock = `<div class="marketbar"><span>${PHASE_ICON[c.phase]} Hari ${c.day}, ${c.label} · ${PHASE_NAME[c.phase]}</span><small>${{ pagi: 'Warga mulai beraktivitas', siang: 'Pasar sedang ramai', sore: 'Warga berkumpul di taman', malam: 'Sebagian warga sudah di rumah' }[c.phase]}</small></div>`;
      if (cur === 'requests') {
        const list = g.state.requests.list;
        return t + clock + (list.length ? list.map((r) => {
          const v = vs.get(r.npc); const have = g.manager.carriedCount(r.item) + g.inventory.count(r.item);
          return `<div class="card"><div class="card-head"><b>❗ ${esc(v?.name || '-')}</b><span class="price">${formatMoney(r.reward)}</span></div>
            <div class="card-sub">Butuh ${r.qty} ${ITEMS[r.item].icon} ${ITEMS[r.item].name} · kamu punya ${have} · +${r.xp} XP · berakhir ${formatDuration((r.expiresAt - now) / Math.max(1, g.state.speed))}<br>${esc(v ? vs.activityLabel(v) : '')} · ${esc(v ? g.world.locationName(v.x, v.z) : '')}</div>
            <div class="row wrap">${btn('🧭 Datangi', 'gotoNpc', r.npc, '', { cls: 'sm primary', disabled: !v || v.hidden })}${btn('Serahkan', 'npcFulfill', r.id, '', { cls: 'sm', disabled: !v || !vs.isNear(v) || have < r.qty })}</div></div>`;
        }).join('') : `<p class="empty">Belum ada permintaan. Warga baru akan meminta barang dalam ${formatDuration(g.state.requests.next / Math.max(1, g.state.speed))}.</p>`)
          + '<p class="note">Datangi warga bertanda ❗ lalu tekan F (atau tombol Aksi) untuk berbicara dan menyerahkan barang. Barang diambil dari bawaan dulu, lalu dari gudang.</p>';
      }
      if (cur === 'people') {
        const visible = vs.list.filter((v) => !v.hidden).length;
        return t + clock + `<p class="note">${visible} dari ${vs.list.length} warga sedang di luar rumah.</p><table class="tbl">${vs.list.map((v) => `<tr><td><b class="link" data-act="selNpc" data-a="${v.id}">${esc(v.name)}</b>${vs.requestOf(v.id) ? ' ❗' : ''}<br><small>${VILLAGER_ROLES[v.role]}</small></td><td><small>${esc(vs.activityLabel(v))}</small></td><td>${v.hidden ? '' : btn('🧭', 'gotoNpc', v.id, '', { cls: 'sm', title: 'Datangi' })}</td></tr>`).join('')}</table>`;
      }
      const places = [['market', '🏪 Pasar Desa', 'Kios sayur, biji-bijian, buah, olahan & grosir 24 jam'], ['dock', '📦 Dermaga bongkar muat', 'Tempat Truk Antar menjual muatan'], ['dealer', '🚜 Dealer Kendaraan', 'Beli pikap, traktor, Truk Antar'], ['park', '🌳 Taman Desa', 'Tempat warga berkumpul sore hari'], ['homes', '🏠 Pemukiman', '10 rumah warga'], ['warehouse', '📦 Gudang pertanian', 'Muat & setor barang']];
      return t + clock + `<div class="cards">${places.map(([id, n, d]) => `<div class="card"><div class="card-head"><b>${n}</b>${btn('🧭 Pergi', 'gotoPlace', id, '', { cls: 'sm' })}</div><div class="card-sub">${d}</div></div>`).join('')}</div>`;
    },
  },
};
