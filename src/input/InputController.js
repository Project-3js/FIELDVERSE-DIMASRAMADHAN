import * as THREE from 'three';
import { GRID } from '../core/constants.js';
import { BUILDINGS } from '../data/buildings.js';
import { footprint } from '../systems/GridSystem.js';
import { entityCenter } from '../render/WorldView.js';
import { STALLS } from '../data/town.js';

const HALF = GRID / 2;

// Input hybrid mouse + layar sentuh: pilih, bangun, tanam, panen, hapus, pindah, kamera.
export class InputController {
  constructor({ canvas, sceneMgr, game, view, ui, audio, effects }) {
    Object.assign(this, { canvas, sm: sceneMgr, game, view, ui, audio, effects });
    this.cam = sceneMgr.cameraCtl;
    this.mode = { kind: 'select' };
    this.selected = null;       // { kind: 'entity'|'worker', id }
    this.pointers = new Map();
    this.ray = new THREE.Raycaster(); this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.hoverTile = null; this.lastPaint = null; this.enabled = true;
    this.moveKeys = new Set(); this.shift = false; this.lastClick = null;
    this.bind();
  }

  // Ganti dunia aktif (menu demo ↔ permainan)
  setWorld(game, view) {
    this.game = game; this.view = view; this.selected = null; this.mode = { kind: 'select' };
    this.pointers.clear(); this.painting = false;
  }

  bind() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e, true));
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.cam.zoomBy(e.deltaY > 0 ? 0.88 : 1.14); }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => { this.cam.keys.clear(); this.moveKeys.clear(); });
  }

  // Vektor gerak manajer relatif terhadap arah kamera
  // Keyboard (WASD) dan joystick layar sentuh memakai jalur gerak yang sama.
  // Keyboard didahulukan bila keduanya aktif. Hasil: vektor dunia + besaran analog.
  managerInput() {
    const k = this.moveKeys; const yaw = this.cam.yaw;
    let mx = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0);
    let mz = (k.has('s') ? 1 : 0) - (k.has('w') ? 1 : 0);
    let run = this.shift, mag = mx || mz ? 1 : 0;
    if (!mx && !mz && this.joystick?.vec.mag > 0) { const j = this.joystick.vec; mx = j.x; mz = j.y; mag = j.mag; run = j.run; }
    if (!mx && !mz) return { x: 0, z: 0, run: false, mag: 0 };
    const len = Math.hypot(mx, mz); const ux = mx / len * mag, uz = mz / len * mag;
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    return { x: rx * ux - fx * uz, z: rz * ux - fz * uz, run, mag };
  }

  walkManager(t) {
    const r = this.game.manager.walkTo(t.x, t.z);
    if (r.ok) { this.cam.follow = true; this.view.pingTile?.(t.x, t.z); } else this.ui.result(r);
  }

  // Konversi posisi layar → tile grid
  tileFromEvent(e) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.sm.camera);
    const p = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(this.plane, p)) return null;
    return { x: Math.floor(p.x + HALF), z: Math.floor(p.z + HALF), wx: p.x, wz: p.z };
  }

  // Origin bangunan agar kursor berada di tengah footprint
  originFor(type, rot, tile) {
    const f = footprint(type, rot);
    return { x: tile.x - Math.floor((f.w - 1) / 2), z: tile.z - Math.floor((f.h - 1) / 2) };
  }

  setMode(mode) {
    const prev = this.mode;
    this.mode = mode;
    if (this.game) {
      if ((prev?.kind === 'build' || prev?.kind === 'move') && mode.kind === 'select') this.game.tutorial.notify('cancelBuild');
      this.game.tutorial.notify('mode', mode);
    }
    this.view.showGhost(null);
    this.view.setGridVisible(mode.kind === 'build' || mode.kind === 'move' || this.ui.settings.showGrid);
    if (mode.kind !== 'select' && mode.kind !== 'move') this.select(null);
    this.ui.onModeChange(mode);
    this.refreshHover();
  }

  select(sel) {
    this.selected = sel;
    if (sel?.kind === 'entity') this.view.setSelection(this.game.get(sel.id));
    else this.view.setSelection(null);
    this.view.selectedChar = sel && sel.kind !== 'entity' ? sel : null;
    if (sel?.kind === 'entity') this.game.tutorial.notify('select', this.game.get(sel.id));
    this.ui.onSelect(sel);
  }

  onKey(e, down) {
    if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    this.shift = k === 'shift' ? down : e.shiftKey;
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { e.preventDefault(); if (down) this.cam.keys.add(k); else this.cam.keys.delete(k); return; }
    // WASD menggerakkan Farm Manager (Shift = berlari)
    if (['w', 'a', 's', 'd'].includes(k)) { if (down && this.enabled) { this.moveKeys.add(k); this.cam.follow = true; } else this.moveKeys.delete(k); return; }
    if (!down || !this.enabled) return;
    if (k === 'q') this.cam.rotate(-1);
    else if (k === 'e') this.cam.rotate(1);
    else if (k === 'f') this.ui.managerInteract();
    else if (k === 'g') { if (this.game.state.manager.vehicleId) this.ui.handle('mgrExit'); else this.ui.managerInteract(); }
    else if (k === 'm') this.ui.app.toggleBigMap();
    else if (k === 'c') this.ui.toggleFollow();
    else if (k === 'r') this.rotateCurrent();
    else if (k === 'escape') { if (this.mode.kind !== 'select') this.setMode({ kind: 'select' }); else if (this.selected) this.select(null); else this.ui.togglePause(); }
    else if (k === 'delete' || k === 'backspace') { if (this.selected?.kind === 'entity') this.ui.confirmRemove(this.selected.id); }
    else if (k === ' ') { e.preventDefault(); this.ui.togglePauseSpeed(); }
    else if (k === '1' || k === '2' || k === '3') this.ui.setSpeed(Number(k));
    else if (k === '+' || k === '=') this.cam.zoomBy(1.15);
    else if (k === '-') this.cam.zoomBy(0.87);
    else if (k === 'b') this.ui.openPanel('build');
    else if (k === 'h') this.setMode({ kind: 'harvest' });
  }

  rotateCurrent() {
    if (this.mode.kind === 'build' || this.mode.kind === 'move') { this.mode.rot = ((this.mode.rot || 0) + 1) % 4; this.refreshHover(); this.audio.play('click'); this.game.tutorial.notify('rotate'); }
    else if (this.selected?.kind === 'entity') { const r = this.game.rotate(this.selected.id); this.ui.result(r); if (r.ok) { this.audio.play('build'); this.select(this.selected); } }
  }

  onDown(e) {
    if (!this.enabled) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, type: e.pointerType });
    if (this.pointers.size === 2) { this.pinch = this.pinchState(); this.painting = false; return; }
    this.dragged = false; this.painting = false; this.lastPaint = null;
    const t = this.tileFromEvent(e);
    // Mode cat (seret untuk membangun jalan/lahan, menanam, memanen, menghapus) — mouse kiri atau sentuh satu jari
    if (e.button === 0 && t && this.isPaintMode()) { this.painting = true; this.paintAt(t); }
  }

  isPaintMode() {
    const m = this.mode;
    if (m.kind === 'build') return true;
    return m.kind === 'plant' || m.kind === 'harvest';
  }

  pinchState() {
    const [a, b] = [...this.pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  }

  onMove(e) {
    const p = this.pointers.get(e.pointerId);
    if (p) {
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (this.pointers.size === 2) {
        const n = this.pinchState();
        if (this.pinch && n.d > 0) { this.cam.zoomBy(n.d / this.pinch.d); this.cam.panPixels(n.mx - this.pinch.mx, n.my - this.pinch.my); }
        this.pinch = n; this.dragged = true; return;
      }
      if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 6) this.dragged = true;
      if (this.painting && p.button === 0) {
        const t = this.tileFromEvent(e);
        if (t) this.paintAt(t);
      } else if (this.dragged) this.cam.panPixels(dx, dy);
    }
    if (e.target === this.canvas || p) { const t = this.tileFromEvent(e); this.updateHover(t, e); }
  }

  onUp(e, cancel) {
    const p = this.pointers.get(e.pointerId); if (!p) return;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size > 0) { this.pinch = null; return; }
    if (cancel) { this.painting = false; return; }
    if (p.button === 2 && !this.dragged) {
      if (this.mode.kind !== 'select') this.setMode({ kind: 'select' });
      else { const t = this.tileFromEvent(e); if (t) this.walkManager(t); } // klik kanan = jalan ke sini
      return;
    }
    if (!this.dragged && !this.painting && p.button === 0) { const t = this.tileFromEvent(e); if (t) this.click(t); }
    if (this.painting && this.mode.kind === 'build' && !BUILDINGS[this.mode.type]?.paint && this.mode.type !== 'field') {
      // Bangunan besar: satu kali taruh lalu kembali ke mode pilih (kecuali Shift ditekan)
      if (this.lastBuildOk && !e.shiftKey) this.setMode({ kind: 'select' });
    }
    this.painting = false;
  }

  paintAt(t) {
    const m = this.mode; const g = this.game;
    if (m.kind === 'build') {
      const o = this.originFor(m.type, m.rot || 0, t);
      const keyStr = `${o.x},${o.z}`;
      if (this.lastPaint === keyStr) return; this.lastPaint = keyStr;
      const v = g.grid.canPlace(m.type, o.x, o.z, m.rot || 0);
      if (!v.ok) { if (!this.dragged) this.ui.result({ ok: false, msg: v.reason }); this.lastBuildOk = false; return; }
      const extra = m.type === 'field' && this.ui.lastCrop ? { plannedCrop: this.ui.lastCrop } : {};
      const r = g.build(m.type, o.x, o.z, m.rot || 0, extra);
      this.lastBuildOk = r.ok;
      if (r.ok) { this.audio.play('build'); this.effects.burst(entityCenter(m.type, o.x, o.z, m.rot || 0), 0xd8c79a, 10, 2); }
      else this.ui.result(r);
      return;
    }
    const ent = g.grid.entityAt(t.x, t.z);
    if (!ent || ent.type !== 'field') return;
    if (this.lastPaint === ent.id) return; this.lastPaint = ent.id;
    if (m.kind === 'plant') {
      if (ent.crop) { if (!this.dragged) this.ui.result({ ok: false, msg: 'Lahan masih berisi tanaman' }); return; }
      const r = g.plantField(ent.id, m.crop);
      if (r.ok) { this.audio.play('plant'); this.effects.burst(entityCenter('field', ent.x, ent.z, 0), 0x8fd16a, 8, 1.5); }
      else this.ui.result(r);
    } else if (m.kind === 'harvest') {
      if (!g.crops.isReady(ent)) { if (!this.dragged) this.ui.result({ ok: false, msg: ent.crop ? `Belum siap panen (${this.ui.fmtRemain(ent)})` : 'Lahan kosong' }); return; }
      const r = g.harvestField(ent.id);
      this.ui.result(r);
    }
  }

  click(t) {
    const m = this.mode; const g = this.game;
    if (m.kind === 'remove') {
      const ent = g.grid.entityAt(t.x, t.z);
      if (ent) this.ui.confirmRemove(ent.id); return;
    }
    if (m.kind === 'move') {
      const o = this.originFor(g.get(m.id).type, m.rot, t);
      const r = g.move(m.id, o.x, o.z, m.rot);
      this.ui.result(r);
      if (r.ok) { this.audio.play('build'); const id = m.id; this.setMode({ kind: 'select' }); this.select({ kind: 'entity', id }); }
      return;
    }
    if (m.kind === 'select') {
      if (this.view.managerAt(t.wx, t.wz)) { this.select({ kind: 'manager' }); this.audio.play('click'); return; }
      const w = this.view.workerAt(t.wx, t.wz);
      if (w) { this.select({ kind: 'worker', id: w.id }); this.audio.play('click'); return; }
      const ent = g.grid.entityAt(t.x, t.z);
      // Klik/ketuk ganda pada tile yang bisa dipijak (tanah, jalan, lahan) = Manajer berjalan ke sana
      const now = performance.now(); const l = this.lastClick; this.lastClick = { t: now, x: t.x, z: t.z };
      const dbl = l && now - l.t < 450 && l.x === t.x && l.z === t.z;
      if (dbl && g.world.cost(t.x, t.z, 'walk') < Infinity && !(ent?.type === 'field' && g.crops.isReady(ent))) { this.walkManager(t); this.lastClick = null; return; }
      const npc = this.townView?.npcAt(t.wx, t.wz);
      if (npc) { this.select({ kind: 'npc', id: npc.id }); this.audio.play('click'); return; }
      const veh = this.view.vehicleAt(t.wx, t.wz);
      if (veh && veh.driver !== 'manager') { this.select({ kind: 'vehicle', id: veh.id }); this.audio.play('click'); return; }
      const stall = STALLS.find((s) => s.rect ? t.x >= s.rect[0] && t.x <= s.rect[2] && t.z >= s.rect[1] - 1 && t.z <= s.rect[3] + 1 : t.x >= 39 && t.x <= 44 && t.z >= 3 && t.z <= 8);
      if (stall) { this.select({ kind: 'stall', id: stall.id }); this.audio.play('click'); return; }
      if (ent) {
        // Klik cepat: lahan siap → panen langsung
        if (ent.type === 'field' && g.crops.isReady(ent) && this.selected?.id === ent.id) { this.ui.result(g.harvestField(ent.id)); return; }
        this.select({ kind: 'entity', id: ent.id }); this.audio.play('click');
      } else this.select(null);
    }
  }

  refreshHover() { if (this.hoverTile) this.updateHover(this.hoverTile); else this.view.showGhost(null); }

  updateHover(t) {
    this.hoverTile = t;
    const m = this.mode; const g = this.game;
    if (!t) { this.view.showGhost(null); return; }
    if (m.kind === 'build' || m.kind === 'move') {
      const type = m.kind === 'build' ? m.type : g.get(m.id)?.type;
      if (!type) return;
      const o = this.originFor(type, m.rot || 0, t);
      const v = g.grid.canPlace(type, o.x, o.z, m.rot || 0, m.kind === 'move' ? m.id : 0);
      const afford = m.kind === 'move' || g.economy.canAfford(g.buildCost(type));
      this.view.showGhost(type, o.x, o.z, m.rot || 0, v.ok && afford);
      this.ui.setHint(v.ok ? (afford ? null : `Uang tidak cukup (butuh F$ ${g.buildCost(type).toLocaleString('id-ID')})`) : v.reason);
      return;
    }
    const ent = g.grid.entityAt(t.x, t.z);
    if (m.kind === 'plant' || m.kind === 'harvest') {
      if (ent?.type === 'field') {
        const ok = m.kind === 'plant' ? !ent.crop : g.crops.isReady(ent);
        this.view.showHover(ent, ok ? '#7dff7d' : '#ffb14b');
      } else this.view.showHover(null);
    } else if (m.kind === 'remove') this.view.showHover(ent, '#ff5b4b');
    else this.view.showHover(ent, '#ffffff');
  }
}
