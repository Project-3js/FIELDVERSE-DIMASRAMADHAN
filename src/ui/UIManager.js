import { formatMoney, formatDuration, escapeHtml } from '../core/utils.js';
import { BUILDINGS } from '../data/buildings.js';
import { ITEMS } from '../data/items.js';
import { CROPS } from '../data/crops.js';
import { RESEARCH } from '../data/research.js';
import { STAGES } from '../data/goals.js';
import { xpForLevel } from '../systems/ProgressionSystem.js';
import { ACTION_LABEL } from '../systems/ManagerSystem.js';
import { PANELS } from './panels.js';
import { renderInspector } from './inspector.js';
import * as Screens from './screens.js';
import { STALLS, SPOTS, TOWN_BUILDINGS } from '../data/town.js';
import { VEHICLES } from '../data/vehicles.js';
import { PHASE_ICON, PHASE_NAME } from '../core/clock.js';
import { cargoTotal } from '../systems/cargo.js';
import { INTROS } from '../data/onboarding.js';

const $ = (s) => document.querySelector(s);

// Mengelola seluruh antarmuka: HUD, panel, inspektor, modal, toast, menu.
export class UIManager {
  constructor(app) {
    this.app = app;                       // akses ke game, input, audio, save, dll.
    this.settings = app.settings;
    this.panel = null; this.panelTab = {}; this.lastCrop = 'lettuce';
    this.toastQueue = []; this.alertsOpen = false; this.confirmCb = null;
    document.addEventListener('click', (e) => this.onClick(e));
    // Ketuk di luar lembar "Lainnya" menutupnya
    document.addEventListener('pointerdown', (e) => { if (this.moreOpen && !e.target.closest('#more-sheet, #more-btn')) this.setMore(false); }, true);
    document.addEventListener('input', (e) => this.onInput(e));
    this.refreshTimer = 0;
  }

  get game() { return this.app.game; }
  get input() { return this.app.input; }

  // ---------- Dispatch aksi ----------
  onClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    e.preventDefault();
    this.app.audio.init();
    this.app.audio.play('click');
    try { if (!this.app.tutorialUI?.handle(el.dataset.act, el.dataset.a)) this.handle(el.dataset.act, el.dataset.a, el.dataset.b, el); }
    catch (err) { console.error(err); this.toast('Terjadi kesalahan: ' + err.message, 'bad'); }
    if (el.closest('#more-sheet')) this.setMore(false); // tutup lembar "Lainnya" setelah memilih
    else if (el.dataset.act !== 'moreToggle' && !el.closest('#panel') && !el.closest('#modal')) this.setMore(false);
  }

  onInput(e) {
    const el = e.target;
    if (el.id && el.id.startsWith('q-')) el.dataset.touched = '1';
    if (el.dataset.setting) {
      const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
      this.app.applySetting(el.dataset.setting, v);
    }
  }

  handle(act, a, b, el) {
    const g = this.game; const inp = this.input; const id = Number(a);
    const R = (r) => this.result(r);
    switch (act) {
      // --- menu utama & modal ---
      case 'continue': return this.app.continueGame();
      case 'newgame': return this.app.hasSave() ? this.confirm('Mulai permainan baru? Progres lama akan ditimpa.', () => this.app.newGame()) : this.app.newGame();
      case 'settings': return this.openModal(Screens.settings(this));
      case 'howto': this.tutStep = 0; return this.openModal(Screens.tutorial(this));
      case 'tut': this.tutStep = Number(a); return this.openModal(Screens.tutorial(this));
      case 'tutDone': if (g) g.state.tutorialDone = true; return this.closeModal();
      case 'modalClose': return this.closeModal();
      case 'confirmYes': { const cb = this.confirmCb; this.confirmCb = null; this.closeModal(); return cb && cb(); }
      case 'confirmNo': this.confirmCb = null; return this.closeModal();
      case 'pause': return this.togglePause();
      case 'resume': return this.closeModal();
      case 'saveNow': this.app.saveGame(true); return;
      case 'quitMenu': this.app.saveGame(); this.closeModal(); return this.app.toMainMenu();
      case 'exportSave': return this.app.exportSave();
      case 'importSave': return this.app.importSave($('#import-text')?.value || '');
      case 'deleteSave': return this.confirm('Hapus semua data save? Tindakan ini tidak bisa dibatalkan.', () => this.app.deleteSave());
      case 'toggleAlerts': this.alertsOpen = !this.alertsOpen; return this.renderAlerts();
      case 'moreToggle': return this.setMore(!this.moreOpen);
    }
    if (!g) return;
    switch (act) {
      case 'tool':
        if (a === 'build') return this.openPanel('build');
        if (a === 'plant') return this.openPanel('plant');
        inp.setMode({ kind: a }); if (a !== 'select') this.closePanel(); return;
      case 'panel': return this.panel === a ? this.closePanel() : this.openPanel(a);
      case 'closePanel': this.helpOpen = false; return this.closePanel();
      case 'introOk': (g.state.onboarding || (g.state.onboarding = {}))[a] = true; return this.renderPanel('keep');
      case 'panelHelp': this.helpOpen = !this.helpOpen; return this.renderPanel(true);
      case 'tab': this.panelTab[this.panel] = a; return this.renderPanel(true);
      case 'buildType': inp.setMode({ kind: 'build', type: a, rot: 0 }); if (this.isMobile()) this.closePanel(); return;
      case 'plantCrop': this.lastCrop = a; g.state.manager.plantCrop = a; inp.setMode({ kind: 'plant', crop: a }); if (this.isMobile()) this.closePanel(); return;
      case 'speed': return this.setSpeed(Number(a));
      case 'sell': { const qty = b === 'all' ? g.inventory.count(a) : Number(b); const r = g.market.sell(a, qty); if (r.ok) { this.app.audio.play('coin'); this.toast(`Terjual ${r.qty} ${ITEMS[a].name}: +${formatMoney(r.total)}`, 'good'); } else R(r); return this.renderPanel(); }
      case 'sellAll': { let total = 0; for (const [it, n] of Object.entries(g.state.inventory)) if (n > 0 && ITEMS[it].category !== 'supply' && (a !== 'crops' || ITEMS[it].category === 'crop')) { const r = g.market.sell(it, n); if (r.ok) total += r.total; } if (total) { this.app.audio.play('coin'); this.toast(`Penjualan: +${formatMoney(total)}`, 'good'); } else this.toast('Tidak ada barang untuk dijual', 'warn'); return this.renderPanel(); }
      case 'buySeeds': { const r = g.market.buySeeds(a, Number(b)); if (r.ok) this.toast(`Membeli ${b} bibit ${CROPS[a].name} (-${formatMoney(r.cost)})`, 'info'); else R(r); return this.renderPanel(); }
      case 'buyFert': { const r = g.market.buyFertilizer(Number(b)); if (r.ok) this.toast(`Membeli ${b} pupuk`, 'info'); else R(r); return this.renderPanel(); }
      case 'policy': g.state.policy[a] = !g.state.policy[a]; return this.renderPanel();
      case 'hire': { const r = g.workers.hire(); if (r.ok) this.toast(`${r.worker.name} bergabung sebagai pekerja Tani`, 'good'); else R(r); return this.renderPanel(); }
      case 'fire': return this.confirm(`Berhentikan ${g.workers.get(id)?.name}?`, () => { R(g.workers.fire(id)); if (this.input.selected?.id === id) this.input.select(null); this.renderPanel(); });
      case 'wtask': g.tutorial.notify('workerTask'); R(g.workers.setTask(id, b)); this.renderPanel(); return this.renderInspector();
      case 'wprio': { g.tutorial.notify('workerTask'); const w = g.workers.get(id); if (w) w.priority = b; this.renderPanel(); return this.renderInspector(); }
      case 'warea': { g.tutorial.notify('workerTask'); const w = g.workers.get(id); if (w) { g.workers.release(w); w.area = Number(b); w.state = 'idle'; w.path = []; w.job = null; } this.renderPanel(); return this.renderInspector(); }
      case 'selWorker': inp.select({ kind: 'worker', id }); return this.focusWorker(id);
      case 'research': { const r = g.research.start(a); if (r.ok) this.toast(`Riset dimulai: ${RESEARCH[a].name}`, 'info'); else R(r); return this.renderPanel(); }
      case 'caccept': R(g.contracts.accept(id)); return this.renderPanel();
      case 'cdeliver': { const r = g.contracts.deliver(id); if (r.ok && !r.done) this.toast(`Terkirim ${r.n} unit`, 'info'); else if (!r.ok) R(r); return this.renderPanel(); }
      case 'cabandon': return this.confirm('Batalkan kontrak? Kamu terkena penalti 10% hadiah.', () => { g.contracts.abandon(id); this.renderPanel(); });
      case 'region': { const r = g.expansion.buy(id); if (r.ok) { this.app.audio.play('level'); this.app.focusRegion(id); } else R(r); return this.renderPanel(); }
      case 'fieldPlant': { const r = g.plantField(id, b); if (r.ok) { this.lastCrop = b; this.app.audio.play('plant'); } else R(r); return this.renderInspector(); }
      case 'fieldPlan': { const r = g.setPlannedCrop(id, b === 'none' ? null : b); R(r); if (r.ok) g.tutorial.notify('plan'); return this.renderInspector(); }
      case 'buildRotate': return inp.rotateCurrent();
      case 'buildDone': return inp.setMode({ kind: 'select' });
      case 'harvestSel': R(g.harvestField(id)); return this.renderInspector();
      case 'toggle': R(g.toggleActive(id)); return this.renderInspector();
      case 'repair': { const r = g.repair(id); if (r.ok) this.toast(`Mesin diperbaiki (-${formatMoney(r.cost)})`, 'good'); else R(r); return this.renderInspector(); }
      case 'mcrop': R(g.setMachineCrop(id, b === 'none' ? null : b)); return this.renderInspector();
      case 'moveSel': { const e = g.get(id); if (e) inp.setMode({ kind: 'move', id, rot: e.rot }); this.toast('Klik lokasi baru. R untuk memutar, Esc untuk batal.', 'info'); return; }
      case 'rotateSel': { const r = g.rotate(id); R(r); if (r.ok) { this.app.audio.play('build'); inp.select({ kind: 'entity', id }); } return; }
      case 'removeSel': return this.confirmRemove(id);
      case 'deselect': return inp.select(null);
      case 'mgrAct': return this.managerInteract();
      case 'mgrSelect': inp.select({ kind: 'manager' }); this.app.sm.cameraCtl.follow = true; return;
      case 'follow': return this.toggleFollow();
      case 'mgrDeposit': case 'mgrBag': return this.openPanel('storage');
      case 'mgrExit': { const r = g.manager.exit(); R(r); if (r.ok) this.app.audio.play('click'); return this.renderManagerBar(true); }
      case 'mapToggle': return this.app.toggleBigMap();
      // --- pasar fisik ---
      case 'openStall': this.closeModal(); this.stallId = a; return this.openPanel('stall');
      case 'qtyStep': { const inp2 = document.getElementById(a); if (inp2) inp2.value = Math.max(1, Math.min(Number(inp2.max) || 1, (Number(inp2.value) || 1) + Number(b))); return; }
      case 'stallSell': {
        const st = STALLS.find((x) => x.id === this.stallId); const qEl = document.getElementById(`q-${a}`);
        const qty = Math.floor(Number(qEl?.value || 0));
        if (!Number.isFinite(qty) || qty <= 0) return this.toast('Masukkan jumlah yang valid', 'warn');
        const r = g.market.sellAtStall(st, a, qty, g.manager.containers());
        if (r.ok) { this.app.audio.play('coin'); this.toast(`Terjual ${r.qty} ${ITEMS[a].name} di ${st.name.split(' (')[0]}: +${formatMoney(r.total)}`, 'good'); this.app.coinFx(r.total); } else R(r);
        return this.renderPanel('keep');
      }
      case 'stallSellAll': {
        const st = STALLS.find((x) => x.id === this.stallId); let total = 0, n = 0;
        for (const id of Object.keys(ITEMS)) { if (!g.market.stallAccepts(st, id) || !g.manager.carriedCount(id)) continue; const r = g.market.sellAtStall(st, id, g.manager.carriedCount(id), g.manager.containers()); if (r.ok) { total += r.total; n += r.qty; } else { R(r); break; } }
        if (n) { this.app.audio.play('coin'); this.toast(`Terjual ${n} barang: +${formatMoney(total)}`, 'good'); this.app.coinFx(total); }
        return this.renderPanel('keep');
      }
      // --- gudang: muat & setor ---
      case 'load': { const r = g.manager.load(a, b === 'max' ? Infinity : Number(b)); if (r.ok) this.toast(`Dimuat ${r.n} ${ITEMS[a].name} ke ${g.manager.carrierName()}`, 'info'); else R(r); return this.renderPanel('keep'); }
      case 'deposit': R(g.manager.deposit(a)); return this.renderPanel('keep');
      case 'depositAll': { const r = g.manager.depositAll(); if (r.ok) this.toast(`Disetor ${r.n} barang ke gudang`, 'info'); else R(r); return this.renderPanel('keep'); }
      // --- kendaraan ---
      case 'buyVehicle': { const r = g.vehicles.buy(a); if (r.ok) { this.app.audio.play('build'); this.toast(`${VEHICLES[a].name} dibeli dan diparkir di samping gudang`, 'good'); this.panelTab.vehicles = 'own'; } else R(r); return this.renderPanel('keep'); }
      case 'sellVehicle': return this.confirm('Jual kendaraan ini dengan harga 50%?', () => { R(g.vehicles.sell(id)); this.renderPanel('keep'); });
      case 'gotoVehicle': { const v = g.vehicles.get(id); if (v) this.walkManager(v.x, v.z); return; }
      case 'selVehicle': inp.select({ kind: 'vehicle', id }); { const v = g.vehicles.get(id); if (v) this.app.focusWorld(v.x, v.z); } return;
      case 'deliveryMode': g.state.delivery.mode = a; return this.renderPanel('keep');
      case 'deliveryKeep': g.state.delivery.keep = Number(a); return this.renderPanel('keep');
      case 'deliveryItem': g.state.delivery.items[a] = !g.state.delivery.items[a]; return this.renderPanel('keep');
      // --- desa & warga ---
      case 'gotoPlace': return this.gotoPlace(a);
      case 'gotoStall': { const st = STALLS.find((x) => x.id === a); if (st) this.walkManager(st.front[0], st.front[1]); return; }
      case 'gotoNpc': { const v = g.villagers.get(a); if (v) { this.walkManager(v.x, v.z); this.toast(`Menuju ${v.name}`, 'info'); } return; }
      case 'selNpc': { inp.select({ kind: 'npc', id: a }); const v = g.villagers.get(a); if (v && !v.hidden) this.app.focusWorld(v.x, v.z); return; }
      case 'talk': return this.openDialog(a);
      case 'npcFulfill': { const r = g.villagers.fulfill(Number(a)); if (r.ok) { this.app.audio.play('coin'); this.toast(`${r.npc.name}: "Terima kasih!" +${formatMoney(r.reward)}`, 'good'); this.app.coinFx(r.reward); if (!$('#modal').hidden) this.openDialog(r.npc.id, 'thanks'); } else R(r); return this.renderPanel('keep'); }
      case 'npcContract': { const r = g.villagers.offerContract(a); if (r.ok) { this.toast(`Kontrak diterima: ${r.contract.qty} ${ITEMS[r.contract.item].name} (${formatMoney(r.contract.reward)})`, 'good'); this.openDialog(a, 'contract'); } else R(r); return; }
      case 'npcTip': return this.openDialog(a, 'tip');
      case 'train': { const r = g.workers.train(id); if (r.ok) { this.app.audio.play('level'); this.toast(`Pelatihan selesai (-${formatMoney(r.cost)})`, 'good'); } else R(r); this.renderPanel(); return this.renderInspector(); }
      case 'focus': { const e = g.get(id); if (e) { this.app.focusEntity(e); inp.select({ kind: 'entity', id }); } return; }
    }
  }

  // ---------- Farm Manager ----------
  managerInteract() {
    if (!this.game || !this.app.inGame) return;
    const r = this.game.manager.interact();
    if (!r.ok) return this.result(r);
    this.app.audio.play(r.kind === 'harvest' ? 'harvest' : r.kind === 'plant' ? 'plant' : 'click');
    if (r.ui === 'storage') this.openPanel('storage');
    else if (r.ui === 'stall') { this.stallId = r.stall; this.openPanel('stall'); }
    else if (r.ui === 'talk') this.openDialog(r.npc);
    else if (r.ui === 'dealer') { this.panelTab.vehicles = 'buy'; this.openPanel('vehicles'); }
    this.renderManagerBar(true);
  }

  // Manajer berjalan ke titik dunia (tile float) memakai pathfinding
  walkManager(x, z) {
    const r = this.game.manager.walkTo(Math.floor(x), Math.floor(z));
    if (r.ok) { this.app.sm.cameraCtl.follow = true; if (this.isMobile()) this.closePanel(); } else this.result(r);
    return r;
  }
  gotoPlace(id) {
    const g = this.game;
    const dealer = TOWN_BUILDINGS.find((b) => b.id === 'dealer');
    const targets = { market: [43, 12.5], dock: SPOTS.dock, dealer: dealer.door, park: [56, 10], homes: [50.5, 24.5], farm: [17.5, 15.5] };
    if (id === 'warehouse') { const t = this.nearestStorageTile(); return this.walkManager(t[0] + 0.5, t[1] + 0.5); }
    const t = targets[id]; if (!t) return;
    const r = this.walkManager(t[0], t[1]);
    if (r.ok) this.toast(`Menuju ${{ market: 'Pasar Desa', dock: 'dermaga pasar', dealer: 'Dealer Kendaraan', park: 'Taman Desa', homes: 'pemukiman', farm: 'pertanian' }[id]}`, 'info');
    void g;
  }

  // Dialog warga (modal)
  openDialog(npcId, extra) {
    const g = this.game; const d = g.villagers.dialog(npcId); if (!d) return;
    const lines = d.lines.slice();
    if (extra === 'tip') lines.push(g.villagers.tip());
    if (extra === 'thanks') lines.push('Terima kasih banyak, barangnya bagus sekali!');
    if (extra === 'contract') lines.push('Kontraknya sudah saya catat. Lihat menu Kontrak ya.');
    const v = g.villagers.get(npcId);
    const opts = d.options.filter((o) => !(extra === 'thanks' && o.act === 'fulfill')).map((o) => {
      const act = { fulfill: 'npcFulfill', openStall: 'openStall', npcContract: 'npcContract', npcTip: 'npcTip' }[o.act] || o.act;
      return `<button class="btn ${o.primary ? 'primary' : ''}" data-act="${act}" data-a="${escapeHtml(o.a)}">${escapeHtml(o.label)}</button>`;
    }).join('');
    this.openModal(`<div class="dialog"><div class="dlg-who"><span class="dlg-face" style="background:${v.look.outfit.primary}">${escapeHtml(d.name.split(' ').pop()[0])}</span><div><b>${escapeHtml(d.name)}</b><small>${escapeHtml(d.role)} · ${escapeHtml(g.villagers.activityLabel(v))}</small></div></div>
      ${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}
      <div class="row wrap end">${opts}<button class="btn" data-act="modalClose">Sampai jumpa</button></div></div>`);
  }
  toggleFollow() {
    const c = this.app.sm.cameraCtl; c.follow = !c.follow;
    this.toast(c.follow ? 'Kamera mengikuti Manajer' : 'Kamera bebas', 'info'); this.renderManagerBar(true);
  }
  nearestStorageTile() {
    const g = this.game; const m = g.state.manager;
    const p = g.grid.nearestStoragePath(Math.floor(m.x), Math.floor(m.z));
    const last = p && p.length ? p[p.length - 1] : { x: Math.floor(m.x), z: Math.floor(m.z) };
    return [last.x, last.z];
  }
  renderManagerBar(force) {
    const g = this.game; if (!g) return;
    const m = g.state.manager; const near = m.action ? null : g.manager.nearby();
    const act = $('#mgr-act'); const fol = $('#mgr-follow');
    const label = m.action ? `${ACTION_LABEL[m.action.kind]}…` : near ? near.label : 'Tidak ada aksi';
    if (force || act._l !== label) { act.innerHTML = `<i>✋</i><span>${escapeHtml(label)}</span>`; act._l = label; }
    act.disabled = !near; act.classList.toggle('ready', !!near);
    fol.classList.toggle('on', this.app.sm.cameraCtl.follow);
    const carry = $('#mgr-carry'); const c = g.manager.carrier(); const n = cargoTotal(c);
    carry.hidden = !n;
    if (n) { const txt = `🎒 ${n}/${g.manager.carrierCap()} ${Object.entries(c).filter(([, q]) => q > 0).slice(0, 3).map(([id]) => ITEMS[id].icon).join('')}`; if (carry._t !== txt) { carry.textContent = txt; carry._t = txt; } }
    const vb = $('#mgr-veh'); vb.hidden = !m.vehicleId;
    if (m.vehicleId) { const v = g.vehicles.get(m.vehicleId); vb.querySelector('span').textContent = `Turun`; vb.title = `Turun dari ${VEHICLES[v.type].name}`; }
    act.querySelector('i').textContent = near?.kind === 'talk' ? '💬' : near?.kind === 'stall' ? '🏪' : near?.kind === 'drive' ? '🚜' : near?.kind === 'storage' ? '📦' : near?.kind === 'exit' ? '🚪' : '✋';
    return near;
  }

  result(r) {
    if (!r) return;
    if (!r.ok && r.msg) { this.toast(r.msg, 'warn'); this.app.audio.play('error'); }
  }

  isMobile() { return window.innerWidth < 760 || window.innerHeight < 520; } // HP potret & landscape

  // ---------- HUD ----------
  showHud(v) { $('#hud').hidden = !v; }

  renderHud() {
    const g = this.game; if (!g) return;
    const s = g.state;
    const c = g.clock();
    $('#hud-clock').textContent = `${PHASE_ICON[c.phase]} ${c.label}`; $('#hud-day').textContent = `Hari ${c.day} · ${PHASE_NAME[c.phase]}`;
    const loc = `📍 ${g.world.locationName(s.manager.x, s.manager.z)}`; const le = $('#loc-label'); if (le.textContent !== loc) le.textContent = loc;
    const sum = g.economy.summary(3, true);
    $('#hud-money').textContent = formatMoney(s.money);
    const rate = sum.perMin;
    const rEl = $('#hud-rate'); rEl.textContent = `${rate >= 0 ? '+' : ''}${formatMoney(rate)}/mnt`; rEl.className = rate >= 0 ? 'pos' : 'neg';
    $('#hud-level').textContent = s.level;
    const need = xpForLevel(s.level);
    $('#hud-xpbar').style.width = `${Math.min(100, s.xp / need * 100)}%`;
    $('#hud-xp').textContent = `${Math.floor(s.xp)}/${need} XP`;
    const cap = g.inventory.capacity(), used = g.inventory.used();
    $('#hud-storage').textContent = `${used}/${cap}`;
    const sb = $('#hud-storagebar'); sb.style.width = `${Math.min(100, cap ? used / cap * 100 : 100)}%`; sb.className = 'bar-fill' + (used >= cap ? ' bad' : used / cap > 0.9 ? ' warn' : '');
    $('#hud-workers').textContent = `${s.workers.length}/${g.workers.housing()}`;
    $('#hud-stage').textContent = STAGES[g.progression.computeStage()].name;
    document.querySelectorAll('[data-act="speed"]').forEach((b) => b.classList.toggle('on', Number(b.dataset.a) === s.speed));
    this.renderGoal();
    this.renderAlerts();
    this.renderContext();
  }

  renderGoal() { this.app.tutorialUI?.renderPanel(); }


  renderAlerts() {
    const list = this.game?.problems.list || [];
    const btn = $('#alerts-btn'); const box = $('#alerts-list');
    btn.textContent = list.length ? `⚠ ${list.length} masalah` : '✓ Lancar';
    btn.className = list.some((p) => p.sev >= 3) ? 'bad' : list.length ? 'warn' : 'ok';
    box.hidden = !this.alertsOpen || !list.length;
    if (!box.hidden) {
      const html = list.slice(0, 8).map((p) => `<div class="alert sev${p.sev}" ${p.entityId ? `data-act="focus" data-a="${p.entityId}"` : ''}>
        <b>${escapeHtml(p.title)}</b><span>${escapeHtml(p.reason)}</span><em>Solusi: ${escapeHtml(p.fix)}</em></div>`).join('');
      if (box._html !== html) { box.innerHTML = html; box._html = html; }
    }
  }

  setHint(text) {
    const el = $('#hint');
    const m = this.input?.mode;
    let base = '';
    if (!m || m.kind === 'select') {
      const near = this.game && !this.game.state.manager.action ? this.game.manager.nearby() : null;
      if (near) base = `Tekan F atau tombol Aksi: ${near.label}`;
    }
    if (m?.kind === 'build') base = `Membangun ${BUILDINGS[m.type].name} (${formatMoney(BUILDINGS[m.type].cost)}) · klik/seret untuk menaruh · R putar · klik kanan, Pilih, atau Esc untuk selesai`;
    else if (m?.kind === 'plant') base = `Menanam ${CROPS[m.crop].name} · klik/seret di lahan kosong · Pilih atau Esc untuk selesai`;
    else if (m?.kind === 'harvest') base = 'Memanen · klik/seret di lahan yang siap panen · Pilih atau Esc untuk selesai';
    else if (m?.kind === 'remove') base = 'Menghapus · klik objek (uang kembali 50%) · Pilih atau Esc untuk selesai';
    else if (m?.kind === 'move') base = 'Memindahkan · klik lokasi baru · R putar · Esc batal';
    el.innerHTML = base ? `${escapeHtml(base)}${text ? ` <b>— ${escapeHtml(text)}</b>` : ''}` : '';
    el.hidden = !base;
    el.dataset.kind = (!m || m.kind === 'select') && !text ? 'near' : (m?.kind || '');
  }

  onModeChange(m) {
    $('#build-bar').hidden = !(m.kind === 'build' || m.kind === 'move');
    document.body.classList.toggle('mode-build', m.kind === 'build' || m.kind === 'move');
    document.querySelectorAll('[data-act="tool"]').forEach((b) => b.classList.toggle('on', b.dataset.a === m.kind));
    this.syncNav(); this.renderContext();
    this.setHint(null);
  }

  // ---------- Panel ----------
  openPanel(name) {
    if (!PANELS[name]) return;
    if (this.panel !== name) this.helpOpen = false;
    this.game?.tutorial.notify('panel', name);
    this.panel = name;
    $('#panel').hidden = false;
    document.querySelectorAll('[data-act="panel"]').forEach((b) => b.classList.toggle('on', b.dataset.a === name));
    if (name === 'build') document.querySelector('[data-act="tool"][data-a="build"]')?.classList.add('on');
    this.syncNav();
    this.renderPanel(true);
  }
  // Onboarding fitur: kartu singkat saat panel/kategori pertama kali dibuka, atau saat tombol ? ditekan
  introKeys() {
    const keys = [this.panel];
    if (this.panel === 'build') keys.push(`build:${this.panelTab.build || 'farm'}`);
    return keys.filter((k) => INTROS[k]);
  }
  introHtml() {
    const seen = this.game.state.onboarding || (this.game.state.onboarding = {});
    const keys = this.introKeys();
    const show = this.helpOpen ? keys : keys.filter((k) => !seen[k]).slice(0, 1); // satu kartu sekaligus agar tidak ramai
    return show.map((k) => `<div class="intro"><b>ℹ️ ${escapeHtml(INTROS[k].title)}</b><ul>${INTROS[k].lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>${!seen[k] ? `<button class="btn sm" data-act="introOk" data-a="${k}">Mengerti</button>` : ''}</div>`).join('');
  }

  closePanel() {
    this.panel = null; $('#panel').hidden = true;
    document.querySelectorAll('[data-act="panel"]').forEach((b) => b.classList.remove('on'));
    this.syncNav();
  }
  // ---------- Navigasi (tampilan saja) ----------
  setMore(open) {
    this.moreOpen = !!open; const sh = $('#more-sheet'); if (!sh) return;
    sh.hidden = !this.moreOpen; $('#more-btn')?.setAttribute('aria-expanded', String(this.moreOpen));
    document.body.classList.toggle('more-open', this.moreOpen);
    this.syncNav();
  }
  syncNav() {
    const btn = $('#more-btn'); if (!btn) return;
    const inSheet = !!document.querySelector('#more-sheet .on');
    btn.classList.toggle('on', this.moreOpen || inSheet);
    document.body.classList.toggle('panel-open', !!this.panel);
  }
  // Tombol Panen kontekstual: tampil bila ada lahan siap panen atau mode panen aktif
  renderContext() {
    const g = this.game; const el = $('#ctx-harvest'); if (!g || !el) return;
    let n = 0; for (const e of Object.values(g.state.entities)) if (e.type === 'field' && g.crops.isReady(e)) n++;
    const active = this.input?.mode?.kind === 'harvest';
    el.hidden = !(n > 0 || active);
    const t = n ? String(n) : ''; const c = $('#ctx-harvest-n'); if (c.textContent !== t) c.textContent = t;
  }
  renderPanel(force = false) {
    if (!this.panel || !this.game) return;
    const p = PANELS[this.panel];
    const body = $('#panel-body');
    const html = this.introHtml() + p.render(this, this.game);
    if (!force && body._html === html) return;
    const scroll = body.scrollTop;
    // pertahankan angka yang sedang diketik pemain saat panel diperbarui
    const keep = {}; body.querySelectorAll('input[id]').forEach((el) => { if (document.activeElement === el || el.dataset.touched) keep[el.id] = el.value; });
    $('#panel-title').textContent = this.panel === 'stall' ? (STALLS.find((x) => x.id === this.stallId)?.name.split(' (')[0] || p.title) : p.title;
    body.innerHTML = html; body._html = html;
    for (const [id, v] of Object.entries(keep)) { const el = document.getElementById(id); if (el) { el.value = Math.min(Number(el.max) || Infinity, Number(v) || 1); el.dataset.touched = '1'; } }
    body.scrollTop = force === true ? 0 : scroll;
  }

  // ---------- Inspektor ----------
  onSelect() { this.renderInspector(true); }
  renderInspector(force = false) {
    const el = $('#inspector');
    const sel = this.input?.selected;
    if (!sel || !this.game) { el.hidden = true; el._html = ''; return; }
    const html = renderInspector(this, this.game, sel);
    if (!html) { el.hidden = true; return; }
    el.hidden = false;
    if (force || el._html !== html) { el.innerHTML = html; el._html = html; }
  }

  fmtRemain(f) { return formatDuration(this.game.crops.remaining(f) / Math.max(1, this.game.state.speed)); }

  // ---------- Kecepatan & jeda ----------
  setSpeed(n) { if (!this.game) return; this.game.setSpeed(n); this.renderHud(); }
  togglePauseSpeed() { if (!this.game) return; if (this.game.state.speed === 0) this.setSpeed(this._lastSpeed || 1); else { this._lastSpeed = this.game.state.speed; this.setSpeed(0); } }
  togglePause() {
    if (!this.game) return;
    if (!$('#modal').hidden) return this.closeModal();
    this.openModal(Screens.pause(this));
  }

  // ---------- Modal ----------
  openModal(html) {
    this.app.joystick?.reset();
    const m = $('#modal'); m.innerHTML = `<div class="modal-card">${html}</div>`; m.hidden = false;
    this.app.modalOpen = true;
  }
  closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; this.app.modalOpen = false; }
  confirm(text, cb) { this.confirmCb = cb; this.openModal(Screens.confirm(text)); }
  confirmRemove(id) {
    const e = this.game.get(id); if (!e) return;
    const d = BUILDINGS[e.type];
    const warn = e.type === 'field' && e.crop ? ' Tanaman di lahan ini akan hilang.' : '';
    this.confirm(`Hapus ${d.name}? Kamu mendapat kembali ${formatMoney(Math.floor((e.paid ?? d.cost) * 0.5))}.${warn}`, () => {
      const r = this.game.remove(id); this.result(r);
      if (r.ok) { this.app.audio.play('remove'); if (this.input.selected?.id === id) this.input.select(null); }
    });
  }

  // ---------- Toast ----------
  toast(text, kind = 'info') {
    const box = $('#toasts'); if (!box) return;
    const el = document.createElement('div'); el.className = `toast ${kind}`; el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 3200);
  }

  focusWorker(id) { const w = this.game.workers.get(id); if (w) this.app.focusWorld(w.x, w.z); }

  // Dipanggil dari loop utama
  update(dt) {
    this.refreshTimer -= dt;
    if (this.refreshTimer > 0) return;
    this.refreshTimer = 400;
    this.renderHud(); this.renderPanel(); this.renderInspector(); this.renderManagerBar();
    if (this.input?.mode.kind === 'select') this.setHint(null);
  }
}
