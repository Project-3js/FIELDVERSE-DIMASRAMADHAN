import * as THREE from 'three';
import { GRID, WORLD_W, WORLD_H, TOWN_X0 } from '../core/constants.js';
import { T, TOWN_BUILDINGS, STALLS, SPOTS, LAMPS } from '../data/town.js';
import { VEHICLES } from '../data/vehicles.js';
import { CharacterRig } from './CharacterRig.js';
import * as TM from './TownModels.js';
import { hashRand } from './geometry.js';

const HALF = GRID / 2;
const W = (x) => x - HALF; // tile → koordinat dunia 3D

function signSprite(text, bg = '#f2e3b3', fg = '#5a3c24', w = 3.2) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(8, 8, 496, 112); x.strokeStyle = fg; x.lineWidth = 10; x.strokeRect(8, 8, 496, 112);
  x.fillStyle = fg; x.font = 'bold 60px "Trebuchet MS", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); s.scale.set(w, w / 4, 1); return s;
}

// Desa Fieldverse: tanah, jalan, bangunan, lampu, dan warga (NPC) dengan LOD & culling.
export class TownView {
  constructor(sceneMgr, game, factory) {
    this.sm = sceneMgr; this.game = game; this.f = factory;
    this.root = new THREE.Group(); sceneMgr.scene.add(this.root);
    this.mat = factory.mat.vc;
    // Material bersama: satu perubahan warna menyalakan semua jendela/lampu di malam hari
    this.windowMat = factory.mat.glow; // dipakai bersama dengan bangunan pertanian
    this.bulbMat = new THREE.MeshBasicMaterial({ color: '#d9d4c4' });
    this.poolMat = new THREE.MeshBasicMaterial({ color: '#ffd58a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.buildGround();
    this.buildStructures();
    this.buildLamps();
    this.npcs = new Map();
    this.markMat = new THREE.SpriteMaterial({ map: this.markTexture(), depthTest: false });
    this.cullV = new THREE.Vector3();
    this.lodFrame = 0;
  }

  markTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    x.fillStyle = '#f2b33d'; x.beginPath(); x.arc(32, 32, 28, 0, Math.PI * 2); x.fill(); x.lineWidth = 5; x.strokeStyle = '#fff'; x.stroke();
    x.fillStyle = '#3a2a10'; x.font = 'bold 40px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('!', 32, 35);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  // Tanah desa: satu mesh berwarna per tile (jalan, paving, taman, rumput)
  buildGround() {
    const w = this.game.world; const pos = []; const col = []; const c = new THREE.Color();
    const colors = { [T.GRASS]: '#86b552', [T.ROAD]: '#8c8272', [T.PATH]: '#c9b994', [T.PARK]: '#93c463', [T.BLOCK]: '#bdb39c' };
    for (let z = 0; z < WORLD_H; z++) for (let x = TOWN_X0; x < WORLD_W; x++) {
      const t = w.townTile(x, z); c.set(colors[t]);
      if (t === T.GRASS || t === T.PARK) c.offsetHSL(0, 0, (hashRand(x * 31 + z) - 0.5) * 0.04);
      const x0 = W(x), z0 = W(z), y = t === T.ROAD ? 0.01 : 0.005;
      pos.push(x0, y, z0, x0, y, z0 + 1, x0 + 1, y, z0, x0 + 1, y, z0, x0, y, z0 + 1, x0 + 1, y, z0 + 1);
      for (let i = 0; i < 6; i++) col.push(c.r, c.g, c.b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; this.root.add(m);
    // marka jalan putus-putus di jalan utama
    const dash = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.01, 0.06), new THREE.MeshBasicMaterial({ color: '#efe6cf' }), 14);
    const mtx = new THREE.Matrix4();
    for (let i = 0; i < 14; i++) { mtx.makeTranslation(W(TOWN_X0 + 0.5 + i * 2), 0.02, W(16)); dash.setMatrixAt(i, mtx); }
    this.root.add(dash);
  }

  place(obj, rect, rotY = 0) {
    const cx = (rect[0] + rect[2] + 1) / 2, cz = (rect[1] + rect[3] + 1) / 2;
    obj.position.set(W(cx), 0, W(cz)); obj.rotation.y = rotY; this.root.add(obj);
  }

  addModel({ geo, glow }, rect, rotY = 0) {
    const g = new THREE.Group();
    const m = new THREE.Mesh(geo, this.mat); m.castShadow = true; m.receiveShadow = true; g.add(m);
    if (glow) { const gm = new THREE.Mesh(glow, this.windowMat); g.add(gm); }
    this.place(g, rect, rotY); return g;
  }

  buildStructures() {
    for (const b of TOWN_BUILDINGS) {
      const w = b.rect[2] - b.rect[0] + 1, d = b.rect[3] - b.rect[1] + 1;
      if (b.kind === 'market_hall') this.addModel(TM.marketHall(w, d), b.rect);
      else if (b.kind === 'dock') this.addModel(TM.dock(w, d), b.rect);
      else if (b.kind === 'dealer') this.addModel(TM.dealer(w, d), b.rect);
      else if (b.kind === 'fountain') this.addModel(TM.fountain(), b.rect);
      else if (b.kind === 'house') this.addModel(TM.house(b.style, w, d), b.rect, b.face === 2 ? Math.PI : 0);
    }
    for (const s of STALLS) if (s.rect) this.addModel(TM.stall(s.color), s.rect);
    // bangku taman
    const benchGeo = TM.bench();
    SPOTS.parkBench.forEach(([x, z]) => { const m = new THREE.Mesh(benchGeo, this.mat); m.castShadow = true; m.position.set(W(x), 0, W(z) + (z < 8 ? -0.25 : 0.25)); m.rotation.y = z < 8 ? 0 : Math.PI; this.root.add(m); });
    // pohon taman & desa (instanced)
    const trees = [];
    for (const [x, z] of [[53.5, 4.5], [62.3, 4.5], [53.5, 12.3], [62.3, 12.3], [55.5, 4.2], [60, 12.4], [36.8, 3], [36.8, 7], [36.8, 12], [62.6, 25.5], [62.6, 32.5], [44.5, 33], [41, 33.2], [48.5, 32.8], [56, 32.8], [59.5, 17.4], [42.5, 17.6]]) trees.push([x, z]);
    for (const v of [0, 1]) {
      const list = trees.filter((t, i) => i % 2 === v);
      const geo = this.f.cached(`b:tree:${v}`, () => this.f.buildingGeo('tree', 1, 1, v));
      const im = new THREE.InstancedMesh(geo, this.mat, list.length); const mtx = new THREE.Matrix4();
      list.forEach(([x, z], i) => { const s = 1.2 + hashRand(i * 3 + v) * 0.5; mtx.compose(new THREE.Vector3(W(x), 0, W(z)), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); im.setMatrixAt(i, mtx); });
      im.castShadow = true; this.root.add(im);
    }
    // tumpukan peti di area bongkar muat
    const crate = TM.crateStack();
    for (const [x, z] of [[45.6, 8.3], [49.3, 7.4], [37.5, 13.6]]) { const m = new THREE.Mesh(crate, this.mat); m.castShadow = true; m.position.set(W(x), 0, W(z)); this.root.add(m); }
    // papan nama
    const signs = [['PASAR DESA', 43, 1.6, '#f2b33d', '#3a2a10'], ['TAMAN DESA', 57.5, 3.4], ['DEALER', 39.5, 17.2, '#e2793a', '#ffffff'], ['PEMUKIMAN', 50.5, 18.2], ['DESA →', 34, 13.8, '#f2b33d', '#3a2a10']];
    for (const [t, x, z, bg, fg] of signs) { const s = signSprite(t, bg, fg, t.length > 8 ? 3.4 : 2.4); s.position.set(W(x), t === 'PASAR DESA' ? 4.2 : 1.9, W(z)); this.root.add(s); }
    // label kios
    for (const st of STALLS.filter((s) => s.rect)) {
      const short = st.name.split(' ')[1];
      const s = signSprite(short, st.color, '#ffffff', 1.5); s.position.set(W(st.rect[0] + 1), 1.9, W(10.2)); this.root.add(s);
    }
  }

  buildLamps() {
    const n = LAMPS.length; const mtx = new THREE.Matrix4();
    const post = new THREE.InstancedMesh(TM.lampPost(), this.mat, n);
    const bulb = new THREE.InstancedMesh(TM.lampBulb(), this.bulbMat, n);
    const pool = new THREE.InstancedMesh(new THREE.CircleGeometry(1.05, 16), this.poolMat, n);
    LAMPS.forEach(([x, z], i) => {
      mtx.makeTranslation(W(x), 0, W(z)); post.setMatrixAt(i, mtx); bulb.setMatrixAt(i, mtx);
      const r = new THREE.Matrix4().makeRotationX(-Math.PI / 2); r.setPosition(W(x) + 0.2, 0.03, W(z)); pool.setMatrixAt(i, r);
    });
    post.castShadow = true; this.root.add(post, bulb, pool);
  }

  // Nyala lampu & jendela mengikuti gelapnya malam (0 = siang, 1 = malam)
  setNight(n) {
    this.windowMat.color.set('#3d4a52').lerp(new THREE.Color('#ffcf73'), n);
    this.bulbMat.color.set('#d9d4c4').lerp(new THREE.Color('#fff4c2'), n);
    this.poolMat.opacity = n * 0.2;
  }

  // ---------- Warga ----------
  npcAnim(v, managerNear) {
    if (v.state === 'move') return 'walk';
    if (v.wave > 0 || managerNear) return 'wave';
    switch (v.act) {
      case 'sell': return 'merchant';
      case 'shop': return 'shop';
      case 'sit': return 'sit';
      case 'gather': return v.talkWith ? 'talk' : 'idle';
      default: return 'idle';
    }
  }

  // Terlihat di layar? (proyeksi ke NDC dengan margin)
  onScreen(x, z) {
    this.cullV.set(W(x), 0.5, W(z)).project(this.sm.camera);
    return Math.abs(this.cullV.x) < 1.15 && Math.abs(this.cullV.y) < 1.2;
  }

  update(dt, quality) {
    const vs = this.game.villagers; const m = this.game.state.manager; const seen = new Set();
    const zoom = this.sm.cameraCtl.zoom;
    const far = zoom < 0.95;              // diperkecil jauh → LOD statis
    const shadows = quality === 'high' && zoom > 1.1;
    for (const v of vs.list) {
      seen.add(v.id);
      let rec = this.npcs.get(v.id);
      if (!rec) {
        const rig = new CharacterRig(v.look);
        const mark = new THREE.Sprite(this.markMat); mark.scale.set(0.45, 0.45, 1); mark.position.y = 1.35; mark.visible = false; mark.renderOrder = 997;
        rig.root.add(mark);
        rec = { rig, mark, dir: v.dir }; this.root.add(rig.root); this.npcs.set(v.id, rec);
      }
      const r = rec.rig.root;
      // NPC di dalam rumah / di luar layar tidak dirender & tidak dianimasikan
      if (v.hidden || !this.onScreen(v.x, v.z)) { r.visible = false; continue; }
      r.visible = true;
      r.position.set(W(v.x), 0, W(v.z));
      const d = v.dir - rec.dir; rec.dir += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt / 150); r.rotation.y = rec.dir;
      const hasReq = !!vs.requestOf(v.id);
      rec.mark.visible = hasReq; if (hasReq) rec.mark.position.y = 1.35 + Math.sin(performance.now() / 300) * 0.06;
      const near = Math.hypot(v.x - m.x, v.z - m.z) < 2.2 && v.state !== 'move' && v.act !== 'sit' && v.act !== 'sell';
      if (v.wave > 0) v.wave -= dt;
      if (near && !rec.faced) { v.dir = Math.atan2(m.x - v.x, m.z - v.z); rec.faced = true; } else if (!near) rec.faced = false;
      rec.rig.setLOD(far);
      if (far) { r.position.y = v.state === 'move' ? Math.abs(Math.sin(performance.now() / 120 + v.x)) * 0.03 : 0; continue; }
      rec.rig.setShadow(shadows);
      rec.nearT = near ? (rec.nearT || 0) + dt : 0; // melambai sebentar saat Manajer mendekat
      rec.rig.update(dt, this.npcAnim(v, near && rec.nearT < 1800), false);
    }
    for (const [id, rec] of this.npcs) if (!seen.has(id)) { this.root.remove(rec.rig.root); rec.rig.dispose(); this.npcs.delete(id); }
  }

  // Warga di dekat titik dunia (untuk klik)
  npcAt(wx, wz) {
    let best = null, bd = 0.55;
    for (const v of this.game.villagers.list) { if (v.hidden) continue; const d = Math.hypot(W(v.x) - wx, W(v.z) - wz); if (d < bd) { bd = d; best = v; } }
    return best;
  }

  dispose() { this.sm.scene.remove(this.root); for (const r of this.npcs.values()) r.rig.dispose(); }
}

// Model kendaraan pemain (pikap, traktor, truk antar)
export function vehicleGeometry(factory, type) {
  return factory.cached(`veh:${type}`, () => (type === 'pickup' ? TM.pickupTruck() : type === 'tractor' ? TM.tractor() : TM.deliveryTruck()));
}
export function driverGeometry(factory, worker) { return factory.cached(`drv:${worker ? 'w' : 'm'}`, () => TM.driverFigure(worker ? '#3b7fae' : '#1d5f55')); }
export const VEHICLE_SEAT = { pickup: [0, 0.52, 0.18], tractor: [0, 0.6, -0.15], delivery: [0, 0.58, 0.55] };
export { VEHICLES };
