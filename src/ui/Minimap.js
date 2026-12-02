import { GRID, CHUNK, CHUNKS_PER_SIDE, WORLD_W, WORLD_H, TOWN_X0 } from '../core/constants.js';
import { BUILDINGS, isProduction, isStorage } from '../data/buildings.js';
import { T, TOWN_BUILDINGS, STALLS } from '../data/town.js';
import { footprint } from '../systems/GridSystem.js';

// Mini-map 2D: wilayah (terkunci/dimiliki), bangunan penting, pasar, rumah warga,
// kendaraan, warga, dan posisi Manajer. Ketuk/klik untuk memindahkan kamera.
export class Minimap {
  constructor(app, canvas) {
    this.app = app; this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.base = document.createElement('canvas'); this.key = ''; this.timer = 0; this.big = false;
    canvas.addEventListener('click', (e) => this.onClick(e));
  }

  get game() { return this.app.game; }

  resize() {
    const r = this.canvas.getBoundingClientRect(); const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(64, Math.round(r.width * dpr)), h = Math.max(36, Math.round(r.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; this.base.width = w; this.base.height = h; this.key = ''; }
    this.sx = w / WORLD_W; this.sz = h / WORLD_H;
  }

  onClick(e) {
    const r = this.canvas.getBoundingClientRect();
    const tx = (e.clientX - r.left) / r.width * WORLD_W, tz = (e.clientY - r.top) / r.height * WORLD_H;
    this.app.sm.cameraCtl.follow = false;
    this.app.focusWorld(tx, tz);
  }

  rect(c, x, z, w, h, color) { c.fillStyle = color; c.fillRect(x * this.sx, z * this.sz, Math.max(1, w * this.sx), Math.max(1, h * this.sz)); }

  label(c, text, x, z, color = '#fff', size = 10) {
    const dpr = this.canvas.width / this.canvas.getBoundingClientRect().width || 1;
    c.font = `bold ${Math.round(size * dpr * (this.big ? 1.4 : 1))}px "Trebuchet MS", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 3 * dpr; c.strokeStyle = 'rgba(20,30,20,.85)'; c.strokeText(text, x * this.sx, z * this.sz); c.fillStyle = color; c.fillText(text, x * this.sx, z * this.sz);
  }

  // Lapisan statis: digambar ulang hanya bila tata letak berubah
  drawBase() {
    const g = this.game; const c = this.base.getContext('2d');
    c.clearRect(0, 0, this.base.width, this.base.height);
    c.fillStyle = '#4f7a35'; c.fillRect(0, 0, this.base.width, this.base.height);
    for (let i = 0; i < CHUNKS_PER_SIDE * CHUNKS_PER_SIDE; i++) {
      const cx = (i % CHUNKS_PER_SIDE) * CHUNK, cz = Math.floor(i / CHUNKS_PER_SIDE) * CHUNK;
      const owned = g.state.unlockedChunks.includes(i);
      this.rect(c, cx, cz, CHUNK, CHUNK, owned ? '#7fb24a' : '#62754f');
      if (!owned) { // arsiran wilayah terkunci
        c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1;
        for (let k = -CHUNK; k < CHUNK; k += 2) { c.beginPath(); c.moveTo((cx + k) * this.sx, cz * this.sz); c.lineTo((cx + k + CHUNK) * this.sx, (cz + CHUNK) * this.sz); c.stroke(); }
      }
    }
    for (const e of Object.values(g.state.entities)) {
      const f = footprint(e.type, e.rot); const d = BUILDINGS[e.type];
      const col = e.type === 'field' ? '#8a5a34' : e.type === 'road' ? '#c9bb9c' : e.type === 'conveyor' ? '#555' : isStorage(e.type) ? '#6fa3c8' : isProduction(e.type) ? '#d9583b' : e.type === 'worker_house' ? '#e8a23a' : d.decor ? '#3f7a33' : '#cfc8b8';
      this.rect(c, e.x, e.z, f.w, f.h, col);
    }
    const tc = { [T.ROAD]: '#b8ac92', [T.PATH]: '#e0d2ad', [T.PARK]: '#9dd06a' };
    for (let z = 0; z < WORLD_H; z++) for (let x = TOWN_X0; x < WORLD_W; x++) { const t = g.world.townTile(x, z); if (tc[t]) this.rect(c, x, z, 1, 1, tc[t]); }
    for (const b of TOWN_BUILDINGS) {
      const r = b.rect; const col = b.kind === 'house' ? '#c9774f' : b.kind === 'market_hall' ? '#f2b33d' : b.kind === 'dock' ? '#8f8a80' : b.kind === 'dealer' ? '#e2793a' : '#7fc6e4';
      this.rect(c, r[0], r[1], r[2] - r[0] + 1, r[3] - r[1] + 1, col);
    }
    for (const s of STALLS) if (s.rect) this.rect(c, s.rect[0], s.rect[1], 2, 1, s.color);
    // garis batas pertanian–desa
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(TOWN_X0 * this.sx, 0); c.lineTo(TOWN_X0 * this.sx, this.base.height); c.stroke(); c.setLineDash([]);
    for (let i = 0; i < 9; i++) if (!g.state.unlockedChunks.includes(i)) this.label(c, '🔒', (i % 3) * CHUNK + CHUNK / 2, Math.floor(i / 3) * CHUNK + CHUNK / 2, '#fff', 11);
    this.label(c, 'Pertanian', GRID / 2, GRID / 2 + 4.5, '#fff', 9);
    this.label(c, '🏪 Pasar', 43, 1.8, '#ffe08a', 10);
    this.label(c, 'Taman', 57.5, 13.6, '#d9ffc0', 9);
    this.label(c, '🏠 Pemukiman', 50.5, 34.4, '#ffd9c4', 9);
    this.label(c, 'Dealer', 39.5, 22.6, '#ffd0a8', 8);
  }

  update(dt, force = false) {
    this.timer -= dt; if (this.timer > 0 && !force) return; this.timer = 300;
    if (!this.game || this.canvas.offsetParent === null) return;
    this.resize();
    const g = this.game;
    const key = `${g.grid.version}|${g.state.unlockedChunks.length}|${this.canvas.width}|${this.big}`;
    if (key !== this.key) { this.key = key; this.drawBase(); }
    const c = this.ctx; c.clearRect(0, 0, this.canvas.width, this.canvas.height); c.drawImage(this.base, 0, 0);
    const dpr = this.canvas.width / (this.canvas.getBoundingClientRect().width || 1);
    const dot = (x, z, r, col, stroke) => { c.beginPath(); c.arc(x * this.sx, z * this.sz, r * dpr, 0, Math.PI * 2); c.fillStyle = col; c.fill(); if (stroke) { c.lineWidth = 1 * dpr; c.strokeStyle = stroke; c.stroke(); } };
    for (const v of g.villagers.list) if (!v.hidden) { const req = g.villagers.requestOf(v.id); dot(v.x, v.z, req ? 2.6 : 1.4, req ? '#ffd23f' : 'rgba(255,255,255,.8)', req ? '#3a2a10' : null); }
    for (const w of g.state.workers) if (w.state !== 'drive') dot(w.x, w.z, 1.6, '#3fd16a');
    for (const v of g.state.vehicles) { c.fillStyle = v.type === 'delivery' ? '#f2b33d' : v.type === 'tractor' ? '#e2793a' : '#2cc0c0'; c.fillRect(v.x * this.sx - 3 * dpr, v.z * this.sz - 2 * dpr, 6 * dpr, 4 * dpr); }
    // kotak pandangan kamera
    const cam = this.app.sm.cameraCtl; const vw = cam.viewSize * (cam.aspect || 1.7) / cam.zoom, vh = cam.viewSize / cam.zoom * 1.3;
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1 * dpr;
    c.strokeRect((cam.target.x + GRID / 2 - vw / 2) * this.sx, (cam.target.z + GRID / 2 - vh / 2) * this.sz, vw * this.sx, vh * this.sz);
    // Manajer: panah emas
    const m = g.state.manager;
    c.save(); c.translate(m.x * this.sx, m.z * this.sz); c.rotate(-m.dir + Math.PI);
    c.beginPath(); c.moveTo(0, -6 * dpr); c.lineTo(4.5 * dpr, 5 * dpr); c.lineTo(-4.5 * dpr, 5 * dpr); c.closePath();
    c.fillStyle = '#f2b33d'; c.fill(); c.lineWidth = 1.5 * dpr; c.strokeStyle = '#1d3326'; c.stroke(); c.restore();
  }
}
