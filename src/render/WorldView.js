import * as THREE from 'three';
import { GRID, CHUNK, CHUNKS_PER_SIDE, WORLD_W, VILLAGE_ROAD_Z } from '../core/constants.js';
import { vehicleGeometry, driverGeometry, VEHICLE_SEAT } from './TownView.js';
import { cargoTotal } from '../systems/cargo.js';
import { BUILDINGS, isProduction, isMachine } from '../data/buildings.js';
import { footprint } from '../systems/GridSystem.js';
import { hashRand } from './geometry.js';
import { PAL } from './ModelFactory.js';
import { CharacterRig } from './CharacterRig.js';
import { resolveLook, MANAGER_LOOK } from '../data/characters.js';
import { SUPERVISE_RADIUS } from '../core/constants.js';

const HALF = GRID / 2;
export const tileCenter = (x, z) => new THREE.Vector3(x + 0.5 - HALF, 0, z + 0.5 - HALF);
export function entityCenter(type, x, z, rot) {
  const f = footprint(type, rot);
  return new THREE.Vector3(x + f.w / 2 - HALF, 0, z + f.h / 2 - HALF);
}

function makeIconTexture(symbol, bg) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.beginPath(); x.arc(32, 32, 28, 0, Math.PI * 2); x.fill();
  x.lineWidth = 4; x.strokeStyle = '#ffffff'; x.stroke();
  x.fillStyle = '#ffffff'; x.font = 'bold 36px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(symbol, 32, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Menyinkronkan state logika → objek 3D.
export class WorldView {
  constructor(sceneMgr, game, factory) {
    this.sm = sceneMgr; this.scene = sceneMgr.scene; this.game = game; this.f = factory;
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.entityMeshes = new Map(); this.workerMeshes = new Map(); this.truckMeshes = new Map();
    this.time = 0;
    this.icons = {
      warn: new THREE.SpriteMaterial({ map: makeIconTexture('!', '#d9483b'), depthTest: false }),
      info: new THREE.SpriteMaterial({ map: makeIconTexture('!', '#e8a23a'), depthTest: false }),
      ready: new THREE.SpriteMaterial({ map: makeIconTexture('✓', '#4e9a3e'), depthTest: false }),
    };
    this.buildEnvironment();
    this.buildChunks();
    for (const e of Object.values(game.state.entities)) this.addEntity(e);
    this.overlay = new THREE.Group(); this.scene.add(this.overlay);
    this.makeOverlays();
    const ev = game.events;
    this.unsub = [
      ev.on('built', ({ id }) => this.addEntity(game.get(id))),
      ev.on('removed', ({ id }) => this.removeEntity(id)),
      ev.on('moved', ({ id }) => { this.removeEntity(id); this.addEntity(game.get(id)); }),
      ev.on('regionBought', () => this.buildChunks()),
    ];
  }

  dispose() { this.unsub.forEach((u) => u()); for (const r of this.workerMeshes.values()) r.rig.dispose(); this.mgr?.rig.dispose(); this.scene.remove(this.root); this.scene.remove(this.overlay); this.scene.remove(this.env); this.scene.remove(this.chunkGroup); }

  // ---------- Lingkungan ----------
  buildEnvironment() {
    const env = new THREE.Group(); this.env = env; this.scene.add(env);
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshLambertMaterial({ color: '#5d8f3a' }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.06; outer.receiveShadow = true; env.add(outer);
    // Sungai di selatan peta
    const river = new THREE.Mesh(new THREE.PlaneGeometry(240, 5), new THREE.MeshLambertMaterial({ color: '#5aaed6' }));
    river.rotation.x = -Math.PI / 2; river.position.set(0, -0.04, HALF + 5); env.add(river); this.river = river;
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(240, 1.2), new THREE.MeshLambertMaterial({ color: '#d8c79a' }));
    bank.rotation.x = -Math.PI / 2; bank.position.set(0, -0.05, HALF + 2.2); env.add(bank);
    // Hutan & bukit di sekeliling peta (instanced)
    const trees = []; const rocks = [];
    for (let i = 0; i < 380; i++) {
      const a = hashRand(i) * Math.PI * 2, r = HALF + 3 + hashRand(i + 99) * 26;
      const x = Math.cos(a) * r * 1.05, z = Math.sin(a) * r;
      if (z > HALF + 1 && z < HALF + 9) continue; // jangan di sungai
      if (Math.abs(x) < HALF + 1.5 && Math.abs(z) < HALF + 1.5) continue;
      if (x > HALF - 1 && x < WORLD_W - HALF + 1.5 && Math.abs(z) < HALF + 1.5) continue; // area desa
      trees.push([x, z, hashRand(i + 7)]);
    }
    // hutan di timur desa
    for (let i = 0; i < 70; i++) {
      const x = WORLD_W - HALF + 1.5 + hashRand(i + 300) * 14, z = -HALF - 4 + hashRand(i + 400) * (GRID + 8);
      trees.push([x, z, hashRand(i + 500)]);
    }
    const treeGeos = [0, 1, 2, 3].map((v) => this.f.cached(`b:tree:${v}`, () => this.f.buildingGeo('tree', 1, 1, v)));
    for (let v = 0; v < 4; v++) {
      const list = trees.filter((t, i) => i % 4 === v);
      const im = new THREE.InstancedMesh(treeGeos[v], this.f.mat.vc, list.length);
      const m = new THREE.Matrix4();
      list.forEach(([x, z, s], i) => { const sc = 1.1 + s * 1.2; m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * 6, 0)), new THREE.Vector3(sc, sc, sc)); im.setMatrixAt(i, m); });
      im.castShadow = true; env.add(im);
    }
    for (let i = 0; i < 10; i++) {
      const hill = new THREE.Mesh(this.f.hillGeometry(), this.f.mat.vc);
      const a = (i / 10) * Math.PI * 2 + 0.3; const r = 62 + hashRand(i) * 10;
      hill.position.set(Math.cos(a) * r, -0.5, Math.sin(a) * r * 0.9); hill.scale.set(14 + hashRand(i + 1) * 10, 5 + hashRand(i + 2) * 6, 12);
      env.add(hill);
    }
    this.clouds = [];
  }

  // Tanah per wilayah: wilayah terkunci lebih gelap + pohon & batu sebagai penghalang visual
  buildChunks() {
    if (this.chunkGroup) { this.scene.remove(this.chunkGroup); this.chunkGroup.traverse((o) => { if (o.isMesh && o.userData.own) o.geometry.dispose(); }); }
    const g = new THREE.Group(); this.chunkGroup = g; this.scene.add(g);
    const owned = this.game.state.unlockedChunks;
    const tileGeo = new THREE.PlaneGeometry(CHUNK, CHUNK);
    const matOwned = new THREE.MeshLambertMaterial({ color: PAL.grass });
    const matLocked = new THREE.MeshLambertMaterial({ color: '#b3b98c' });
    for (let i = 0; i < CHUNKS_PER_SIDE * CHUNKS_PER_SIDE; i++) {
      const cx = i % CHUNKS_PER_SIDE, cz = Math.floor(i / CHUNKS_PER_SIDE);
      const isOwned = owned.includes(i);
      const m = new THREE.Mesh(tileGeo, isOwned ? matOwned : matLocked);
      m.rotation.x = -Math.PI / 2; m.position.set(cx * CHUNK + CHUNK / 2 - HALF, -0.02, cz * CHUNK + CHUNK / 2 - HALF); m.receiveShadow = true;
      g.add(m);
      if (!isOwned) {
        const n = 14; const im = new THREE.InstancedMesh(this.f.cached('b:tree:1', () => this.f.buildingGeo('tree', 1, 1, 1)), this.f.mat.vc, n);
        const rk = new THREE.InstancedMesh(this.f.rockGeometry(), this.f.mat.vc, 6);
        const mtx = new THREE.Matrix4();
        const roadZ = VILLAGE_ROAD_Z + 0.5 - HALF;
        for (let k = 0; k < n; k++) { const x = cx * CHUNK + 1 + hashRand(i * 50 + k) * (CHUNK - 2) - HALF; let z = cz * CHUNK + 1 + hashRand(i * 70 + k) * (CHUNK - 2) - HALF; if (Math.abs(z - roadZ) < 1.3) z += z > roadZ ? 1.6 : -1.6; const s = 0.9 + hashRand(k + i) * 0.6; mtx.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(s, s, s)); im.setMatrixAt(k, mtx); }
        for (let k = 0; k < 6; k++) { const x = cx * CHUNK + 1 + hashRand(i * 90 + k) * (CHUNK - 2) - HALF; let z = cz * CHUNK + 1 + hashRand(i * 31 + k) * (CHUNK - 2) - HALF; if (Math.abs(z - roadZ) < 1.3) z += z > roadZ ? 1.6 : -1.6; mtx.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(1.3, 1.3, 1.3)); rk.setMatrixAt(k, mtx); }
        im.castShadow = true; g.add(im); g.add(rk);
        // Papan "dijual"
        const sign = this.makeSign('Dijual');
        sign.position.set(cx * CHUNK + CHUNK / 2 - HALF, 1.6, cz * CHUNK + CHUNK / 2 - HALF); g.add(sign);
      }
    }
    // Batas wilayah milik pemain (pagar tipis)
    const lineMat = new THREE.LineBasicMaterial({ color: '#f2e7c4', transparent: true, opacity: 0.55 });
    for (const i of owned) {
      const cx = i % CHUNKS_PER_SIDE, cz = Math.floor(i / CHUNKS_PER_SIDE);
      const x0 = cx * CHUNK - HALF, z0 = cz * CHUNK - HALF;
      const pts = [[x0, z0], [x0 + CHUNK, z0], [x0 + CHUNK, z0 + CHUNK], [x0, z0 + CHUNK], [x0, z0]].map(([x, z]) => new THREE.Vector3(x, 0.02, z));
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat); l.userData.own = true; g.add(l);
    }
    // Grid bantu (ditampilkan saat mode bangun)
    this.gridHelper = new THREE.GridHelper(GRID, GRID, '#ffffff', '#ffffff');
    this.gridHelper.material.transparent = true; this.gridHelper.material.opacity = 0.14; this.gridHelper.position.y = 0.015;
    this.gridHelper.visible = !!this.showGrid; g.add(this.gridHelper);
  }

  makeSign(text) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const x = c.getContext('2d');
    x.fillStyle = '#f2e3b3'; x.fillRect(8, 8, 240, 80); x.strokeStyle = '#7a5534'; x.lineWidth = 8; x.strokeRect(8, 8, 240, 80);
    x.fillStyle = '#5a3c24'; x.font = 'bold 44px "Trebuchet MS", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 128, 50);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); s.scale.set(2.6, 1, 1); return s;
  }

  setGridVisible(v) { this.showGrid = v; if (this.gridHelper) this.gridHelper.visible = v; }

  // ---------- Entitas ----------
  addEntity(e) {
    if (!e) return;
    const { group, anim } = this.f.building(e.type, e.id);
    const c = entityCenter(e.type, e.x, e.z, e.rot);
    group.position.copy(c); group.rotation.y = -e.rot * Math.PI / 2;
    const rec = { group, anim, type: e.type };
    if (e.type === 'field') {
      const soil = new THREE.Mesh(this.f.cached('soilTop', () => new THREE.PlaneGeometry(1.78, 1.78)), this.f.mat.soil);
      soil.rotation.x = -Math.PI / 2; soil.position.y = 0.105; soil.receiveShadow = true; group.add(soil); rec.soil = soil;
      rec.plants = new THREE.Mesh(new THREE.BufferGeometry(), this.f.mat.vc); rec.plants.castShadow = true; rec.plants.visible = false; group.add(rec.plants);
      rec.cropKey = '';
    }
    if (e.type === 'sprinkler' && anim.mist) anim.mist.scale.setScalar(this.game.mods().sprinklerRadius + 0.5);
    // Jendela yang menyala di malam hari
    const GLOW = { worker_house: [[0.28, 0.24, -0.45, 0.53, 0.69], [0.28, 0.24, 0.45, 0.53, 0.69]], research_lab: [[1.5, 0.2, 0, 0.57, 0.72]], warehouse: [[0.45, 0.2, 0.95, 0.72, 0.85]], garage: [[1.6, 0.08, 0, 0.95, 0.82]] }[e.type];
    if (GLOW) for (const [w, h, x, y, z] of GLOW) { const q = new THREE.Mesh(this.f.cached(`glow:${w}:${h}`, () => new THREE.PlaneGeometry(w, h)), this.f.mat.glow); q.position.set(x, y, z); group.add(q); }
    // ikon status
    const icon = new THREE.Sprite(this.icons.warn); icon.scale.set(0.6, 0.6, 1); icon.position.y = e.type === 'field' ? 1.2 : 2.6; icon.visible = false; icon.renderOrder = 998;
    group.add(icon); rec.icon = icon;
    // animasi muncul
    group.scale.setScalar(0.01); rec.spawn = 0;
    this.root.add(group); this.entityMeshes.set(e.id, rec);
  }

  removeEntity(id) {
    const rec = this.entityMeshes.get(id); if (!rec) return;
    this.root.remove(rec.group); this.entityMeshes.delete(id);
  }

  // ---------- Overlay (pilihan, preview, radius) ----------
  makeOverlays() {
    this.selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: '#ffe066' }));
    this.selBox.visible = false; this.overlay.add(this.selBox);
    this.hoverBox = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, depthWrite: false }));
    this.hoverBox.rotation.x = -Math.PI / 2; this.hoverBox.position.y = 0.03; this.hoverBox.visible = false; this.overlay.add(this.hoverBox);
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#7fd3ff', transparent: true, opacity: 0.16, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.025; this.ring.visible = false; this.overlay.add(this.ring);
    this.ghost = null; this.ghostType = null;
  }

  setSelection(e) {
    if (!e) { this.selBox.visible = false; this.ring.visible = e === null ? false : this.ring.visible; return; }
    const f = footprint(e.type, e.rot); const c = entityCenter(e.type, e.x, e.z, e.rot);
    this.selBox.visible = true; this.selBox.position.set(c.x, 0.6, c.z); this.selBox.scale.set(f.w + 0.06, 1.2, f.h + 0.06);
    const r = this.radiusOf(e.type);
    if (r) this.showRing(e.type, e.x, e.z, e.rot, r); else this.ring.visible = false;
  }

  radiusOf(type) {
    const d = BUILDINGS[type];
    if (type === 'sprinkler') return this.game.mods().sprinklerRadius;
    return d?.radius || 0;
  }
  showRing(type, x, z, rot, r) {
    const f = footprint(type, rot); const c = entityCenter(type, x, z, rot);
    this.ring.visible = true; this.ring.position.set(c.x, 0.025, c.z); this.ring.scale.set(f.w + r * 2, f.h + r * 2, 1);
  }

  // Preview bangunan saat mode bangun/pindah
  showGhost(type, x, z, rot, valid) {
    if (!type) { if (this.ghost) this.ghost.visible = false; this.hoverBox.visible = false; this.ring.visible = false; return; }
    if (this.ghostType !== type) {
      if (this.ghost) this.overlay.remove(this.ghost);
      const { group } = this.f.building(type, 1);
      group.traverse((o) => { if (o.isMesh) { o.material = this.f.mat.ghost; o.castShadow = false; } if (o.isSprite) o.visible = false; });
      this.ghost = group; this.ghostType = type; this.overlay.add(group);
    }
    const c = entityCenter(type, x, z, rot); const f = footprint(type, rot);
    this.ghost.visible = true; this.ghost.position.copy(c); this.ghost.rotation.y = -rot * Math.PI / 2;
    this.ghost.traverse((o) => { if (o.isMesh) o.material = valid ? this.f.mat.ghost : this.f.mat.ghostBad; });
    this.hoverBox.visible = true; this.hoverBox.position.set(c.x, 0.03, c.z); this.hoverBox.scale.set(f.w, f.h, 1);
    this.hoverBox.material.color.set(valid ? '#7dff7d' : '#ff5b4b');
    const r = this.radiusOf(type);
    if (r) this.showRing(type, x, z, rot, r); else this.ring.visible = false;
  }

  // Sorotan tile/entitas untuk alat tanam/panen/hapus
  showHover(e, color, tile) {
    if (!e && !tile) { this.hoverBox.visible = false; return; }
    if (e) {
      const f = footprint(e.type, e.rot); const c = entityCenter(e.type, e.x, e.z, e.rot);
      this.hoverBox.position.set(c.x, 0.2, c.z); this.hoverBox.scale.set(f.w, f.h, 1);
    } else { const c = tileCenter(tile[0], tile[1]); this.hoverBox.position.set(c.x, 0.03, c.z); this.hoverBox.scale.set(1, 1, 1); }
    this.hoverBox.visible = true; this.hoverBox.material.color.set(color);
  }

  // ---------- Update per frame ----------
  update(dt, problems) {
    this.time += dt / 1000; const t = this.time; this._probMap = problems;
    const g = this.game; const ents = g.state.entities;
    for (const [id, rec] of this.entityMeshes) {
      const e = ents[id]; if (!e) continue;
      if (rec.spawn < 1) { rec.spawn = Math.min(1, rec.spawn + dt / 350); const s = rec.spawn; const k = 1 + Math.sin(s * Math.PI) * 0.12; rec.group.scale.setScalar(Math.max(0.01, s * k)); }
      const a = rec.anim;
      if (e.type === 'field') this.updateField(e, rec, t);
      else if (isProduction(e.type)) {
        const running = e.status === 'running';
        if (a.spin && running) a.spin.rotation[a.spinAxis] += dt / 1000 * 2.2;
        if (a.smoke) { a.smoke.visible = running; if (running) a.smoke.children.forEach((p) => { const ph = (t * 0.6 + p.userData.phase) % 1; p.position.set(Math.sin(ph * 6) * 0.08, ph * 1.0, 0); p.scale.setScalar(0.6 + ph * 1.4); p.material.opacity = 0.7 * (1 - ph); }); }
        if (a.lamp) a.lamp.material.color.set(running ? '#55dd55' : e.status === 'paused' ? '#888888' : '#e8a23a');
        if (running) rec.group.children[0].scale.y = 1 + Math.sin(t * 10) * 0.012;
      } else if (isMachine(e.type)) {
        const working = e.status === 'working' || e.status === 'waiting';
        if (a.spin && working) a.spin.rotation[a.spinAxis] += dt / 1000 * 5;
        if (a.lamp) a.lamp.material.color.set(e.status === 'broken' ? '#e8402f' : e.enabled === false ? '#888888' : working ? '#55dd55' : '#e8a23a');
        if (e.status === 'working') rec.group.position.y = Math.abs(Math.sin(t * 12)) * 0.03;
      } else if (e.type === 'sprinkler') {
        if (a.spin && e.powered) a.spin.rotation.y += dt / 1000 * 3;
        if (a.mist) { a.mist.visible = !!e.powered; a.mist.material.opacity = 0.12 + Math.sin(t * 3) * 0.05; a.mist.scale.setScalar(this.radiusOf('sprinkler') + 0.5); }
      } else if (e.type === 'conveyor') { /* tekstur sabuk dianimasikan global */ }
      // ikon masalah
      const p = problems.get(id);
      if (p) { rec.icon.visible = true; rec.icon.material = p.sev >= 2 ? this.icons.warn : this.icons.info; rec.icon.position.y = (e.type === 'field' ? 1.2 : 2.6) + Math.sin(t * 4) * 0.08; }
      else if (e.type !== 'field') rec.icon.visible = false;
    }
    this.f.beltTex.offset.y = (this.f.beltTex.offset.y - dt / 1000 * 0.8) % 1;
    for (const c of this.clouds) { c.position.x += dt / 1000 * 0.6; if (c.position.x > 60) c.position.x = -60; }
    this.updateWorkers(dt); this.updateManager(dt, t); this.updateTrucks(dt, t); this.updateVehicles(dt, t);
    this.updateCharSelection(this.selectedChar);
    if (this.ping) { this.ping.userData.age += dt / 1000; const a = this.ping.userData.age; this.ping.scale.setScalar(1 + a * 1.5); this.ping.material.opacity = Math.max(0, 0.9 - a * 1.2); if (a > 0.8) this.ping.visible = false; }
  }

  updateField(e, rec, t) {
    const g = this.game;
    const stage = g.crops.stage(e);
    const k = e.crop ? `${e.crop}:${stage}` : '';
    if (k !== rec.cropKey) {
      rec.cropKey = k;
      if (e.crop) { rec.plants.geometry = this.f.cropGeometry(e.crop, stage); rec.plants.visible = true; rec.plants.scale.setScalar(0.7); }
      else rec.plants.visible = false;
    }
    if (rec.plants.visible) {
      const ready = stage === 3;
      const target = 1;
      if (rec.plants.scale.x < target) rec.plants.scale.setScalar(Math.min(target, rec.plants.scale.x + 0.02));
      rec.plants.rotation.z = ready ? Math.sin(t * 1.6 + e.id) * 0.015 : 0;
    }
    rec.soil.material = e.irrigated ? this.f.mat.soilWet : this.f.mat.soil;
    const ready = g.crops.isReady(e);
    if (ready) { rec.icon.visible = true; rec.icon.material = this.icons.ready; rec.icon.position.y = 1.2 + Math.sin(t * 3 + e.id) * 0.1; }
    else if (!this._probMap?.get(e.id)) rec.icon.visible = false;
  }

  // Animasi pekerja ditentukan dari state & jenis pekerjaan
  workerAnim(w) {
    if (w.state === 'move') {
      if (w.carry) return 'carry';
      const occ = this.game.grid.entityAt(Math.floor(w.x), Math.floor(w.z));
      return occ && (occ.type === 'road' || occ.type === 'conveyor') ? 'run' : 'walk';
    }
    if (w.state === 'work') return ({ harvest: 'harvest', plant: 'plant', water: 'water', repair: 'operate', pickup: 'lift', deposit: 'lift' })[w.job?.kind] || 'idle';
    if (w.state === 'operate') return 'factory';
    return 'idle';
  }

  updateWorkers(dt) {
    const list = this.game.state.workers; const seen = new Set();
    for (const w of list) {
      seen.add(w.id);
      let rec = this.workerMeshes.get(w.id);
      if (!rec || rec.task !== w.task) {
        if (rec) { this.root.remove(rec.rig.root); rec.rig.dispose(); }
        const rig = new CharacterRig(resolveLook(w.look || { seed: w.id, skin: '#e0ac82', hair: '#2b1d14', hairStyle: 'short', pants: '#3b4a6b', build: 1, shade: 0, hatPick: 0 }, w.task));
        rec = { rig, task: w.task, x: w.x, z: w.z, dir: w.dir || 0 };
        this.root.add(rig.root); this.workerMeshes.set(w.id, rec);
      }
      rec.rig.root.visible = w.state !== 'drive'; // sopir berada di dalam kabin truk
      if (w.state === 'drive') { rec.x = w.x; rec.z = w.z; continue; }
      rec.x += (w.x - rec.x) * Math.min(1, dt / 80); rec.z += (w.z - rec.z) * Math.min(1, dt / 80);
      rec.rig.root.position.set(rec.x - HALF, 0, rec.z - HALF);
      if (w.dir !== undefined) { const d = w.dir - rec.dir; rec.dir += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt / 100); rec.rig.root.rotation.y = rec.dir; }
      rec.rig.update(dt, this.workerAnim(w), !!w.carry);
    }
    for (const [id, rec] of this.workerMeshes) if (!seen.has(id)) { this.root.remove(rec.rig.root); rec.rig.dispose(); this.workerMeshes.delete(id); }
  }

  // Farm Manager (karakter pemain)
  updateManager(dt, t) {
    const m = this.game.state.manager; if (!m) return;
    if (!this.mgr) {
      const rig = new CharacterRig(resolveLook(MANAGER_LOOK), { manager: true });
      // cincin penanda di kaki & penanda di atas kepala agar mudah ditemukan
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 24), new THREE.MeshBasicMaterial({ color: '#f2b33d', transparent: true, opacity: 0.85, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07;
      const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), new THREE.MeshBasicMaterial({ color: '#f2b33d' }));
      marker.position.y = 1.25;
      const aura = new THREE.Mesh(new THREE.RingGeometry(SUPERVISE_RADIUS - 0.06, SUPERVISE_RADIUS, 48), new THREE.MeshBasicMaterial({ color: '#7fc6e4', transparent: true, opacity: 0.35, depthWrite: false }));
      aura.rotation.x = -Math.PI / 2; aura.position.y = 0.075; aura.visible = false;
      const g = new THREE.Group(); g.add(rig.root, ring, marker, aura);
      this.root.add(g);
      this.mgr = { rig, group: g, ring, marker, aura, x: m.x, z: m.z, dir: m.dir };
    }
    const r = this.mgr;
    r.rig.root.visible = !m.vehicleId; r.marker.visible = true; r.ring.visible = !m.vehicleId;
    r.x += (m.x - r.x) * Math.min(1, dt / 50); r.z += (m.z - r.z) * Math.min(1, dt / 50);
    r.group.position.set(r.x - HALF, 0, r.z - HALF);
    const d = m.dir - r.dir; r.dir += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt / 80);
    r.rig.root.rotation.y = r.dir;
    r.marker.position.y = 1.25 + Math.sin(t * 3) * 0.06; r.marker.rotation.y += dt / 600;
    r.aura.visible = !!this.showAura;
    let anim = 'idle';
    if (m.action) anim = ({ harvest: 'harvest', plant: 'plant', water: 'water', repair: 'operate', pickup: 'lift', deposit: 'lift' })[m.action.kind] || 'idle';
    else if (m.moving) anim = m.running ? 'run' : (cargoTotal(m.bag) ? 'carry' : 'walk');
    r.rig.update(dt, anim, cargoTotal(m.bag) > 0);
    if (m.vehicleId) r.marker.position.y = 1.7 + Math.sin(t * 3) * 0.06;
  }

  // Kendaraan pemain (pikap, traktor, truk antar)
  updateVehicles(dt, t) {
    const seen = new Set(); this.vehMeshes = this.vehMeshes || new Map();
    for (const v of this.game.state.vehicles) {
      seen.add(v.id);
      let rec = this.vehMeshes.get(v.id);
      if (!rec) {
        const group = new THREE.Group();
        const body = this.f.mesh(vehicleGeometry(this.f, v.type)); group.add(body);
        const driver = this.f.mesh(driverGeometry(this.f, v.type === 'delivery')); driver.position.set(...VEHICLE_SEAT[v.type]); group.add(driver);
        const cargo = this.f.mesh(this.f.truckCargoGeometry()); cargo.position.set(0, v.type === 'tractor' ? 0.82 : 0.12, v.type === 'pickup' ? -0.28 : -0.1); cargo.scale.setScalar(1.3); group.add(cargo);
        rec = { group, body, driver, cargo, x: v.x, z: v.z, dir: v.dir }; this.root.add(group); this.vehMeshes.set(v.id, rec);
      }
      const k = Math.min(1, dt / 60);
      rec.x += (v.x - rec.x) * k; rec.z += (v.z - rec.z) * k;
      const d = v.dir - rec.dir; rec.dir += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt / 90);
      rec.group.position.set(rec.x - HALF, 0.02, rec.z - HALF); rec.group.rotation.y = rec.dir;
      rec.driver.visible = !!v.driver;
      rec.cargo.visible = v.type !== 'delivery' && cargoTotal(v.cargo) > 0;
      rec.body.position.y = v.moving ? Math.abs(Math.sin(t * 18)) * 0.015 : 0;
    }
    for (const [id, rec] of this.vehMeshes) if (!seen.has(id)) { this.root.remove(rec.group); this.vehMeshes.delete(id); }
  }

  vehicleAt(wx, wz) { for (const v of this.game.state.vehicles) if (Math.hypot(v.x - HALF - wx, v.z - HALF - wz) < 0.7) return v; return null; }

  // Cincin pilihan di bawah karakter yang dipilih
  updateCharSelection(sel) {
    if (!this.charSel) {
      this.charSel = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.38, 24), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.9, depthWrite: false }));
      this.charSel.rotation.x = -Math.PI / 2; this.charSel.position.y = 0.07; this.overlay.add(this.charSel);
    }
    let p = null;
    if (sel?.kind === 'worker') { const rec = this.workerMeshes.get(sel.id); if (rec) p = rec.rig.root.position; }
    if (sel?.kind === 'manager' && this.mgr) p = this.mgr.group.position;
    this.charSel.visible = !!p; if (p) this.charSel.position.set(p.x, 0.07, p.z);
    this.showAura = sel?.kind === 'manager';
  }

  updateTrucks(dt) {
    const list = this.game.state.trucks; const seen = new Set();
    for (const tr of list) {
      seen.add(tr.id);
      let rec = this.truckMeshes.get(tr.id);
      if (!rec) {
        const group = new THREE.Group(); group.add(this.f.mesh(this.f.truckGeometry()));
        const cargo = this.f.mesh(this.f.truckCargoGeometry()); group.add(cargo);
        rec = { group, cargo, x: tr.x, z: tr.z }; this.root.add(group); this.truckMeshes.set(tr.id, rec);
      }
      rec.x += (tr.x - rec.x) * Math.min(1, dt / 60); rec.z += (tr.z - rec.z) * Math.min(1, dt / 60);
      rec.group.position.set(rec.x - HALF, 0.02, rec.z - HALF);
      if (tr.dir !== undefined) { const d = tr.dir - rec.group.rotation.y; rec.group.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt / 120); }
      rec.cargo.visible = !!tr.cargo;
    }
    for (const [id, rec] of this.truckMeshes) if (!seen.has(id)) { this.root.remove(rec.group); this.truckMeshes.delete(id); }
  }

  workerAt(wx, wz) {
    for (const w of this.game.state.workers) if (Math.hypot(w.x - HALF - wx, w.z - HALF - wz) < 0.45) return w;
    return null;
  }
  // Penanda tujuan jalan Manajer
  pingTile(x, z) {
    if (!this.ping) {
      this.ping = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 24), new THREE.MeshBasicMaterial({ color: '#f2b33d', transparent: true, depthWrite: false }));
      this.ping.rotation.x = -Math.PI / 2; this.overlay.add(this.ping);
    }
    const c = tileCenter(x, z); this.ping.position.set(c.x, 0.08, c.z); this.ping.userData.age = 0; this.ping.visible = true;
  }
  managerAt(wx, wz) { const m = this.game.state.manager; return m && Math.hypot(m.x - HALF - wx, m.z - HALF - wz) < 0.5; }
}
