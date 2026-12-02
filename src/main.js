import { SceneManager } from './render/SceneManager.js';
import { ModelFactory } from './render/ModelFactory.js';
import { WorldView, entityCenter } from './render/WorldView.js';
import { Effects } from './render/Effects.js';
import { InputController } from './input/InputController.js';
import { UIManager } from './ui/UIManager.js';
import * as Screens from './ui/screens.js';
import { AudioManager } from './audio/AudioManager.js';
import { Game } from './game/Game.js';
import { createNewState } from './game/GameState.js';
import { SaveSystem, computeOffline } from './save/SaveSystem.js';
import { GRID, CHUNK, CHUNKS_PER_SIDE } from './core/constants.js';
import { ITEMS } from './data/items.js';
import { RESEARCH } from './data/research.js';
import { formatMoney } from './core/utils.js';
import { TownView } from './render/TownView.js';
import { Minimap } from './ui/Minimap.js';
import { Joystick } from './input/Joystick.js';
import { VEHICLES } from './data/vehicles.js';
import { TutorialUI } from './ui/TutorialUI.js';

const HALF = GRID / 2;
const DEFAULT_SETTINGS = { music: 0.4, sfx: 0.7, shadows: 'high', quality: 'high', autosave: 30, showGrid: false, effects: true, showFps: false, joystick: 'auto', joySens: 1, npc: 'normal', minimap: true };
const NPC_COUNT = { few: 12, normal: 22, many: 30 };
const isTouch = () => (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window || navigator.maxTouchPoints > 0;

class App {
  constructor() {
    this.save = new SaveSystem(window.localStorage);
    this.settings = { ...DEFAULT_SETTINGS, ...this.save.loadSettings() };
    this.audio = new AudioManager();
    this.audio.setVolumes(this.settings.music, this.settings.sfx);
    this.inGame = false; this.modalOpen = false;
    this.autosaveTimer = 0; this.fps = { frames: 0, t: 0, value: 0 };
  }

  boot() {
    const canvas = document.getElementById('game-canvas');
    try {
      this.sm = new SceneManager(canvas, this.settings);
    } catch (err) {
      console.error(err);
      document.getElementById('loading').innerHTML = '<div class="fatal"><h2>WebGL tidak tersedia</h2><p>Browser atau kartu grafis tidak mendukung WebGL. Coba Chrome/Edge/Firefox versi terbaru dan aktifkan akselerasi perangkat keras.</p></div>';
      return;
    }
    this.factory = new ModelFactory();
    this.effects = new Effects(this.sm.scene);
    this.effects.enabled = this.settings.effects;
    this.ui = new UIManager(this);
    this.input = new InputController({ canvas, sceneMgr: this.sm, game: null, view: null, ui: this.ui, audio: this.audio, effects: this.effects });
    this.joystick = new Joystick(document.getElementById('joystick'), { sensitivity: this.settings.joySens });
    this.joystick.onStart = () => { this.sm.cameraCtl.follow = true; this.audio.init(); };
    this.input.joystick = this.joystick;
    this.minimap = new Minimap(this, document.getElementById('minimap'));
    this.tutorialUI = new TutorialUI(this);
    this.sm.cameraCtl.onUser = (k) => { if (this.inGame && !this.modalOpen) this.game?.tutorial.notify('camera', k); };
    window.addEventListener('resize', () => this.updateJoystickVisibility());
    this.showMenu();
    document.getElementById('loading').hidden = true;
    window.addEventListener('beforeunload', () => this.saveGame());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.saveGame(); });
    window.addEventListener('pointerdown', () => this.audio.init(), { once: true });
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  hasSave() { return this.save.hasSave(); }

  // ---------- Dunia ----------
  setWorld(game) {
    if (this.view) this.view.dispose();
    if (this.town) this.town.dispose();
    this.game = game;
    this.view = new WorldView(this.sm, game, this.factory);
    this.town = new TownView(this.sm, game, this.factory);
    this.input.townView = this.town;
    this.tutorialUI.bind(game);
    this.view.setGridVisible(this.settings.showGrid);
    this.input.setWorld(game, this.view);
    this.sm.cameraCtl.followFn = () => { const m = game.state.manager; return m && { x: m.x - HALF, z: m.z - HALF }; };
    this.bindGameEvents(game);
  }

  showMenu() {
    // Dunia demo di belakang menu utama (tidak disimpan)
    const s = createNewState();
    s.tutorial.active = false;
    const g = new Game(s, 42, { villagers: NPC_COUNT[this.settings.npc] });
    const fields = g.entitiesOf('field');
    g.plantField(fields[0].id, 'lettuce'); g.plantField(fields[1].id, 'carrot');
    fields[0].growth = fields[0].growTotal; fields[1].growth = fields[1].growTotal * 0.6;
    g.state.level = 5; g.state.money = 99999; g.state.researched.push('cereals', 'horticulture');
    g.build('field', 13, 19, 0, {}); g.plantField(g.entitiesOf('field')[2].id, 'corn'); g.entitiesOf('field')[2].growth = 9e5;
    g.build('field', 16, 19, 0, {}); g.plantField(g.entitiesOf('field')[3].id, 'tomato'); g.entitiesOf('field')[3].growth = 1.4e6;
    g.build('worker_house', 20, 19); g.build('water_tower', 20, 16); g.build('sprinkler', 15, 18);
    g.workers.hire(); g.workers.hire();
    this.inGame = false;
    this.setWorld(g);
    this.input.enabled = false;
    this.ui.showHud(false); this.ui.closePanel();
    document.getElementById('main-menu').hidden = false;
    document.getElementById('btn-continue').disabled = !this.hasSave();
    this.sm.cameraCtl.follow = false; this.sm.cameraCtl.setTarget(-1, 2); this.sm.cameraCtl.goalZoom = 1.4;
  }

  startGame(game) {
    this.setWorld(game);
    this.inGame = true;
    this.input.enabled = true;
    document.getElementById('main-menu').hidden = true;
    this.ui.showHud(true); this.ui.closeModal(); this.ui.closePanel();
    this.sm.cameraCtl.follow = true; this.sm.cameraCtl.goalZoom = 1.3;
    this.input.setMode({ kind: 'select' });
    this.ui.renderHud();
    this.updateJoystickVisibility();
    this.minimap.key = ''; this.minimap.update(0, true);
  }

  // Joystick tampil di perangkat sentuh (atau sesuai pengaturan)
  updateJoystickVisibility() {
    const mode = this.settings.joystick;
    const show = this.inGame && (mode === 'on' || (mode === 'auto' && isTouch()));
    const el = document.getElementById('joystick');
    el.hidden = !show; document.body.classList.toggle('has-joystick', show);
    if (!show) this.joystick.reset();
  }

  toggleBigMap() {
    const w = document.getElementById('minimap-wrap'); this.minimap.big = !this.minimap.big;
    w.classList.toggle('big', this.minimap.big); this.minimap.key = ''; this.minimap.update(0, true);
  }

  // Efek koin di atas Manajer setelah transaksi
  coinFx(total) {
    const m = this.game.state.manager; const p = { x: m.x - HALF, y: 0.6, z: m.z - HALF };
    this.effects.burst(p, 0xf2b33d, 14, 2.6); this.effects.text(p, `+${formatMoney(total)}`, '#ffe28a');
  }

  newGame() {
    this.audio.init();
    this.save.clear();
    const g = new Game(createNewState(), Date.now(), { villagers: NPC_COUNT[this.settings.npc] });
    this.startGame(g);
    this.saveGame();
    this.ui.openModal(Screens.welcome());
  }

  continueGame() {
    this.audio.init();
    const loaded = this.save.load();
    if (!loaded) { this.ui.toast(this.save.lastError ? 'Data save rusak dan tidak bisa dipulihkan. Mulai permainan baru.' : 'Belum ada data save.', 'bad'); return; }
    let g;
    try { g = new Game(loaded.state, Date.now(), { villagers: NPC_COUNT[this.settings.npc] }); }
    catch (err) { console.error(err); this.ui.toast('Gagal memuat save: ' + err.message, 'bad'); return; }
    const off = computeOffline(loaded.savedAt);
    let rep = null;
    if (off.ms > 5000) rep = g.simulateOffline(off.ms);
    this.startGame(g);
    if (loaded.source === 'backup') this.ui.toast('Save utama rusak — dipulihkan dari backup.', 'warn');
    if (rep) this.ui.openModal(Screens.offline(rep, off.warning));
    else if (off.warning) this.ui.toast(off.warning, 'warn');
    this.saveGame();
  }

  toMainMenu() { this.saveGame(); this.showMenu(); }

  saveGame(manual = false) {
    if (!this.inGame || !this.game) return;
    const ok = this.save.save(this.game.state);
    if (manual) this.ui.toast(ok ? 'Permainan tersimpan' : 'Gagal menyimpan: ' + (this.save.lastError?.message || 'penyimpanan penuh'), ok ? 'good' : 'bad');
    else if (!ok) this.ui.toast('Gagal menyimpan otomatis! Periksa ruang penyimpanan browser.', 'bad');
  }

  exportSave() {
    this.saveGame();
    const data = this.save.exportString();
    if (!data) return this.ui.toast('Belum ada save untuk diekspor', 'warn');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = `fieldverse-save-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  importSave(text) {
    const r = this.save.importString(text.trim());
    if (!r.ok) return this.ui.toast(r.msg, 'bad');
    this.ui.closeModal(); this.ui.toast('Save diimpor', 'good'); this.continueGame();
  }
  deleteSave() { this.save.clear(); this.ui.toast('Data save dihapus', 'info'); if (this.inGame) this.showMenu(); else document.getElementById('btn-continue').disabled = true; }

  applySetting(key, v) {
    if (key === 'autosave') v = Number(v);
    this.settings[key] = v;
    this.save.saveSettings(this.settings);
    if (key === 'music' || key === 'sfx') this.audio.setVolumes(this.settings.music, this.settings.sfx);
    if (key === 'shadows' || key === 'quality') { this.sm.applySettings(this.settings); this.sm.resize(); }
    if (key === 'showGrid') this.view?.setGridVisible(v || this.input.mode.kind === 'build');
    if (key === 'effects') this.effects.enabled = v;
    if (key === 'showFps') document.getElementById('fps').hidden = !v;
    if (key === 'joySens') { v = Number(v); this.settings.joySens = v; this.joystick.sensitivity = v; this.save.saveSettings(this.settings); }
    if (key === 'joystick') this.updateJoystickVisibility();
    if (key === 'npc' && this.game) this.game.villagers.setCount(NPC_COUNT[v]);
    if (key === 'minimap') document.getElementById('minimap-wrap').hidden = !v;
  }

  // ---------- Kamera ----------
  focusWorld(tx, tz) { this.sm.cameraCtl.setTarget(tx - HALF, tz - HALF); }
  focusEntity(e) { const c = entityCenter(e.type, e.x, e.z, e.rot); this.sm.cameraCtl.setTarget(c.x, c.z); }
  focusRegion(i) { const cx = i % CHUNKS_PER_SIDE, cz = Math.floor(i / CHUNKS_PER_SIDE); this.focusWorld(cx * CHUNK + CHUNK / 2, cz * CHUNK + CHUNK / 2); this.sm.cameraCtl.goalZoom = 0.8; }

  // ---------- Event game → efek, audio, notifikasi ----------
  bindGameEvents(g) {
    const ev = g.events; const fx = this.effects; const ui = this.ui; const au = this.audio;
    const pos = (id) => { const e = g.get(id); return e ? entityCenter(e.type, e.x, e.z, e.rot) : null; };
    let lastFull = 0;
    ev.on('harvested', ({ id, item, qty, source }) => {
      if (!this.inGame) return;
      const p = pos(id); if (p) { fx.burst(p, 0xf2b33d, 12); fx.text(p, `+${qty} ${ITEMS[item].name}`, '#ffe28a'); }
      if (source === 'player') au.play('harvest');
    });
    ev.on('produced', ({ id, out }) => {
      if (!this.inGame) return;
      const p = pos(id); if (p) { p.y = 1; fx.burst(p, 0xffffff, 8, 3); fx.text(p, Object.entries(out).map(([k, n]) => `+${n} ${ITEMS[k].name}`).join(' '), '#bfe9ff'); }
      au.play('produce');
    });
    ev.on('storageFull', () => { if (!this.inGame) return; const now = performance.now(); if (now - lastFull > 6000) { lastFull = now; ui.toast('Gudang penuh! Jual barang atau bangun gudang baru.', 'bad'); } });
    ev.on('levelUp', ({ level, bonus }) => { if (!this.inGame) return; au.play('level'); ui.toast(`Naik ke level ${level}! Bonus ${formatMoney(bonus)}. Cek menu Bangun & Riset untuk hal baru.`, 'good'); });
    // goalComplete ditangani TutorialUI (banner + saran langkah berikutnya)
    ev.on('stageUp', ({ name }) => { if (this.inGame) ui.toast(`Perusahaan naik tahap: ${name}`, 'good'); });
    ev.on('contractOffer', (o) => { if (this.inGame) ui.toast(`Penawaran kontrak baru dari ${o.client}`, 'info'); });
    ev.on('contractDone', () => { if (this.inGame) au.play('coin'); });
    ev.on('researchDone', ({ id }) => { if (this.inGame) au.play('level'); void RESEARCH[id]; });
    ev.on('toast', ({ text, kind }) => { if (this.inGame) ui.toast(text, kind); });
    ev.on('built', ({ id }) => { const p = pos(id); if (p && this.inGame) fx.burst(p, 0xd8c79a, 14, 2.4); });
    ev.on('request', (r) => { if (this.inGame) ui.toast(`❗ ${g.villagers.get(r.npc)?.name} butuh ${r.qty} ${ITEMS[r.item].name} (menu Desa)`, 'info'); });
    ev.on('requestDone', () => { if (this.inGame) au.play('coin'); });
    ev.on('delivery', ({ units, total }) => { if (this.inGame && units) ui.toast(`🚚 Truk Antar menjual ${units} barang di Pasar Desa: +${formatMoney(total)}`, 'good'); });
    ev.on('vehicleEnter', ({ id }) => { if (this.inGame) ui.toast(`Mengendarai ${VEHICLES[g.vehicles.get(id).type].name}. F/Aksi di dekat gudang atau kios, tombol Turun untuk keluar.`, 'info'); });
  }

  // ---------- Loop utama ----------
  loop(now) {
    const raw = now - this.last; const dt = Math.min(100, raw); this.last = now;
    try {
      if (this.game) {
        const paused = this.inGame && this.modalOpen;
        this.game.manager.input = this.inGame && !paused ? this.input.managerInput() : { x: 0, z: 0, run: false };
        if (!paused) this.game.update(dt);
        if (!this.inGame) this.sm.cameraCtl.goalYaw += dt / 1000 * 0.05;
        this.sm.cameraCtl.update(dt);
        this.view.update(dt, this.game.problems.byEntity);
        this.town.update(dt, this.settings.quality);
        this.tutorialUI.update(raw);
        const night = this.sm.setDaylight(this.game.clock().hour);
        this.town.setNight(night);
        this.effects.update(dt);
        if (this.inGame) {
          this.ui.update(dt);
          if (this.settings.minimap) this.minimap.update(dt);
          this.autosaveTimer += dt;
          if (this.autosaveTimer > this.settings.autosave * 1000) { this.autosaveTimer = 0; this.saveGame(); }
        }
        this.sm.render();
      }
    } catch (err) {
      console.error('[Loop]', err);
      if (!this._errShown) { this._errShown = true; this.ui?.toast('Error: ' + err.message + ' (lihat konsol)', 'bad'); }
    }
    this.fps.frames++; this.fps.t += raw;
    if (this.fps.t > 1000) { this.fps.value = Math.round(this.fps.frames * 1000 / this.fps.t); this.fps.frames = 0; this.fps.t = 0; const el = document.getElementById('fps'); if (el && !el.hidden) el.textContent = `${this.fps.value} FPS`; }
    requestAnimationFrame((t) => this.loop(t));
  }
}

window.addEventListener('error', (e) => console.error('[Global error]', e.error || e.message));
const app = new App();
window.FIELDVERSE = app; // untuk debugging dari konsol
try { app.boot(); } catch (err) { console.error(err); window.__fvFail?.(err.message); }
document.getElementById('fps').hidden = !app.settings.showFps;
