import * as THREE from 'three';
import { PartBuilder, hashRand } from './geometry.js';
import { BUILDINGS } from '../data/buildings.js';

// Palet FIELDVERSE (stylized, original)
export const PAL = {
  grass: '#7fb24a', grassDark: '#5f9440', soil: '#7a5534', soilWet: '#5a3c24', soilLight: '#8e6740',
  road: '#a8987c', roadEdge: '#8a7b62', concrete: '#c9c3b5', steel: '#9aa6ad', steelDark: '#5f6b73',
  wood: '#8c5a35', woodLight: '#b98352', roofRed: '#b5523b', roofTeal: '#3f7f7a', cream: '#efe1bf', white: '#f4f1e8',
  glass: '#8fc7e0', yellow: '#f2b33d', orange: '#e2793a', blue: '#4f9fd0', leaf: '#4e8a3e', leafLight: '#79b450', leafDark: '#2f6a2f',
  dark: '#3a3530',
};

const lambert = (opts) => new THREE.MeshLambertMaterial(opts);

export class ModelFactory {
  constructor() {
    this.geoCache = new Map();
    this.mat = {
      vc: lambert({ vertexColors: true }),
      ghost: new THREE.MeshBasicMaterial({ color: 0x9ff59f, transparent: true, opacity: 0.45, depthWrite: false }),
      ghostBad: new THREE.MeshBasicMaterial({ color: 0xff6b5b, transparent: true, opacity: 0.45, depthWrite: false }),
      soil: lambert({ color: PAL.soil }),
      soilWet: lambert({ color: PAL.soilWet }),
      road: lambert({ color: PAL.road }),
      water: new THREE.MeshLambertMaterial({ color: 0x6fc3e8, transparent: true, opacity: 0.55 }),
      smoke: new THREE.MeshLambertMaterial({ color: 0xeeeeee, transparent: true, opacity: 0.7 }),
      glow: new THREE.MeshBasicMaterial({ color: '#3d4a52', side: THREE.DoubleSide }), // jendela: menyala saat malam
    };
    this.soilTex = this.makeFurrowTexture();
    this.mat.soil.map = this.soilTex; this.mat.soilWet.map = this.soilTex;
    this.beltTex = this.makeBeltTexture();
    this.mat.belt = lambert({ map: this.beltTex });
  }

  makeFurrowTexture() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#d9d0c4' : '#ffffff'; x.fillRect(0, i * 8, 64, 8); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  makeBeltTexture() {
    const c = document.createElement('canvas'); c.width = 32; c.height = 32;
    const x = c.getContext('2d');
    x.fillStyle = '#3d3d3d'; x.fillRect(0, 0, 32, 32);
    x.fillStyle = '#5c5c5c'; for (let i = 0; i < 4; i++) x.fillRect(0, i * 8, 32, 3);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }

  cached(key, fn) { if (!this.geoCache.has(key)) this.geoCache.set(key, fn()); return this.geoCache.get(key); }
  mesh(geo, mat = this.mat.vc, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; return m; }

  // ---------- Tanaman ----------
  // Satu geometri berisi 9 tanaman (3x3) untuk lahan 2x2, per jenis & tahap.
  cropGeometry(crop, stage) {
    return this.cached(`crop:${crop}:${stage}`, () => {
      const b = new PartBuilder();
      for (let i = 0; i < 9; i++) {
        const px = ((i % 3) - 1) * 0.6 + (hashRand(i + 3) - 0.5) * 0.1;
        const pz = (Math.floor(i / 3) - 1) * 0.6 + (hashRand(i + 11) - 0.5) * 0.1;
        const r = hashRand(i * 7 + crop.length);
        this.plant(b, crop, stage, px, pz, r);
      }
      return b.build();
    });
  }

  plant(b, crop, stage, x, z, r) {
    const y0 = 0.12;
    if (stage === 0) { // tunas kecil, warna sesuai jenis
      const tint = { lettuce: '#8fd16a', carrot: '#5aa04a', corn: '#6fb34a', tomato: '#5f9e48', rice: '#9fd27a', wheat: '#8cbf5a', strawberry: '#3f8a3c' }[crop];
      b.box(0.03, 0.08, 0.03, tint, x, y0, z);
      b.sphere(0.05, tint, x - 0.04, y0 + 0.09, z, [1.4, 0.4, 0.8]);
      b.sphere(0.05, tint, x + 0.04, y0 + 0.09, z, [1.4, 0.4, 0.8]);
      return;
    }
    const s = stage === 1 ? 0.5 : stage === 2 ? 0.8 : 1;
    switch (crop) {
      case 'lettuce': {
        const n = 6;
        for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + r; b.sphere(0.11 * s, stage === 3 ? '#7cc24f' : '#93d06a', x + Math.cos(a) * 0.08 * s, y0 + 0.07 * s, z + Math.sin(a) * 0.08 * s, [1.2, 0.6, 1]); }
        b.sphere(0.1 * s, '#c4e88d', x, y0 + 0.12 * s, z, [1, 0.8, 1]);
        break;
      }
      case 'carrot': {
        for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + r; b.cone(0.03, 0.32 * s, '#3f8f3a', x + Math.cos(a) * 0.04, y0 + 0.02, z + Math.sin(a) * 0.04, 5, [Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4]); }
        if (stage >= 2) b.cone(0.07 * s, 0.1, '#ee8a2c', x, y0 - 0.06, z, 7, [Math.PI, 0, 0]);
        break;
      }
      case 'corn': {
        const h = 0.95 * s;
        b.cyl(0.035, 0.045, h, '#6aa23f', x, y0, z, 6);
        for (let k = 0; k < 3; k++) { const a = k * 2.1 + r; b.box(0.04, 0.32 * s, 0.015, '#5d9a3b', x + Math.cos(a) * 0.06, y0 + h * (0.25 + k * 0.2), z + Math.sin(a) * 0.06, [0, a, 0.9]); }
        if (stage >= 2) b.sphere(0.06, stage === 3 ? '#f3c63b' : '#b7d36a', x + 0.06, y0 + h * 0.6, z, [0.8, 1.9, 0.8]);
        if (stage === 3) b.cone(0.05, 0.16, '#c9a35d', x, y0 + h, z, 5);
        break;
      }
      case 'tomato': {
        b.cyl(0.015, 0.015, 0.75 * s + 0.1, '#8c6a43', x + 0.08, y0, z, 4);
        b.sphere(0.16 * s, '#4f8f3c', x, y0 + 0.22 * s, z, [1, 1.1, 1]);
        b.sphere(0.12 * s, '#5b9b44', x + 0.04, y0 + 0.45 * s, z - 0.03);
        if (stage >= 2) for (let k = 0; k < 4; k++) { const a = k * 1.6 + r; b.sphere(0.05, stage === 3 ? '#e2412f' : '#9cc45a', x + Math.cos(a) * 0.13 * s, y0 + (0.18 + (k % 2) * 0.18) * s, z + Math.sin(a) * 0.13 * s); }
        break;
      }
      case 'rice': {
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2 + r; const tilt = 0.25;
          b.box(0.02, 0.5 * s, 0.02, stage === 3 ? '#c8b55a' : '#7cc05a', x + Math.cos(a) * 0.04, y0, z + Math.sin(a) * 0.04, [Math.cos(a) * tilt, 0, Math.sin(a) * tilt]);
          if (stage === 3) b.sphere(0.035, '#e6cf6e', x + Math.cos(a) * 0.15, y0 + 0.45, z + Math.sin(a) * 0.15, [1, 1.6, 1]);
        }
        break;
      }
      case 'wheat': {
        for (let k = 0; k < 9; k++) {
          const ox = (hashRand(k + r * 50) - 0.5) * 0.22, oz = (hashRand(k * 3 + r * 70) - 0.5) * 0.22;
          const col = stage === 3 ? '#d9b44a' : stage === 2 ? '#a8c35a' : '#7fb54d';
          b.box(0.015, 0.62 * s, 0.015, col, x + ox, y0, z + oz);
          if (stage >= 2) b.box(0.04, 0.12, 0.04, stage === 3 ? '#e8c55a' : '#b9cc6a', x + ox, y0 + 0.62 * s, z + oz);
        }
        break;
      }
      case 'strawberry': {
        for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + r; b.sphere(0.09 * s, '#2f7a35', x + Math.cos(a) * 0.1 * s, y0 + 0.06, z + Math.sin(a) * 0.1 * s, [1.3, 0.5, 1.3]); }
        if (stage === 2) for (let k = 0; k < 3; k++) b.sphere(0.03, '#ffffff', x + (k - 1) * 0.08, y0 + 0.13, z + 0.05);
        if (stage === 3) for (let k = 0; k < 4; k++) { const a = k * 1.7 + r; b.cone(0.045, 0.09, '#e0303f', x + Math.cos(a) * 0.15, y0 + 0.02, z + Math.sin(a) * 0.15, 6, [Math.PI, 0, 0]); }
        break;
      }
    }
  }

  // ---------- Bangunan ----------
  // Mengembalikan { group, anim } — anim berisi bagian yang dianimasikan.
  building(type, id = 0) {
    const d = BUILDINGS[type]; const w = d.w, h = d.h;
    const group = new THREE.Group(); const anim = {};
    const geo = this.cached(`b:${type}:${type === 'tree' ? id % 4 : 0}`, () => this.buildingGeo(type, w, h, id));
    group.add(this.mesh(geo, this.mat.vc, !['road', 'conveyor', 'field'].includes(type)));
    // Bagian animasi
    if (type === 'mill') {
      const vane = new THREE.Group(); vane.position.set(0, 1.85, 0.42);
      const vg = this.cached('vane', () => { const b = new PartBuilder(); for (let i = 0; i < 4; i++) b.add(new THREE.BoxGeometry(0.12, 0.85, 0.03), PAL.white, [Math.sin(i * Math.PI / 2) * 0.42, Math.cos(i * Math.PI / 2) * 0.42, 0], [0, 0, -i * Math.PI / 2]); b.sphere(0.08, PAL.wood); return b.build(); });
      vane.add(this.mesh(vg)); group.add(vane); anim.spin = vane; anim.spinAxis = 'z';
    }
    if (type === 'sprinkler') {
      const head = this.mesh(this.cached('sprHead', () => new PartBuilder().box(0.36, 0.05, 0.06, PAL.steel).cyl(0.05, 0.05, 0.08, PAL.blue).build()));
      head.position.y = 0.42; group.add(head); anim.spin = head; anim.spinAxis = 'y';
      const mist = new THREE.Mesh(new THREE.CircleGeometry(1, 24), this.mat.water.clone());
      mist.rotation.x = -Math.PI / 2; mist.position.y = 0.05; mist.material.opacity = 0.18; group.add(mist); anim.mist = mist;
    }
    if (type === 'auto_harvester') {
      const reel = this.mesh(this.cached('reel', () => { const b = new PartBuilder(); b.cyl(0.1, 0.1, 0.7, PAL.yellow, 0, -0.35, 0, 8); for (let i = 0; i < 4; i++) b.add(new THREE.BoxGeometry(0.72, 0.03, 0.03), PAL.dark, [0, Math.cos(i * 1.57) * 0.12, Math.sin(i * 1.57) * 0.12]); return b.build(); }));
      reel.rotation.z = Math.PI / 2; reel.position.set(0, 0.22, 0.38); group.add(reel); anim.spin = reel; anim.spinAxis = 'y';
    }
    if (type === 'conveyor') {
      const belt = new THREE.Mesh(this.cached('belt', () => new THREE.PlaneGeometry(0.72, 1)), this.mat.belt);
      belt.rotation.x = -Math.PI / 2; belt.position.y = 0.17; belt.receiveShadow = true; group.add(belt);
    }
    if (d.recipe || type === 'bakery') {
      // cerobong asap: partikel asap dianimasikan oleh WorldView saat berproduksi
      const smoke = new THREE.Group(); smoke.position.set(-w / 2 + 0.45, 1.7, -h / 2 + 0.45);
      for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(this.cached('smokeGeo', () => new THREE.SphereGeometry(0.12, 6, 5)), this.mat.smoke); p.userData.phase = i / 3; smoke.add(p); }
      smoke.visible = false; group.add(smoke); anim.smoke = smoke;
    }
    if (type === 'auto_planter' || type === 'auto_harvester' || d.recipe) {
      const light = new THREE.Mesh(this.cached('lamp', () => new THREE.SphereGeometry(0.07, 8, 6)), new THREE.MeshBasicMaterial({ color: 0x55dd55 }));
      light.position.set(w / 2 - 0.2, d.recipe ? 1.35 : 0.72, h / 2 - 0.2); group.add(light); anim.lamp = light;
    }
    return { group, anim };
  }

  buildingGeo(type, w, h, id) {
    const b = new PartBuilder();
    const pad = (c = PAL.concrete) => b.box(w - 0.08, 0.06, h - 0.08, c);
    switch (type) {
      case 'field':
        b.box(1.92, 0.1, 1.92, PAL.soilLight); // bingkai; tanah berlubang dibuat terpisah (material bertekstur)
        break;
      case 'road':
        b.box(1, 0.04, 1, PAL.road); b.box(0.9, 0.012, 0.9, '#b3a487', 0, 0.04, 0);
        break;
      case 'conveyor':
        b.box(0.92, 0.12, 1, PAL.steelDark); b.box(0.06, 0.06, 1, PAL.yellow, -0.43, 0.12, 0); b.box(0.06, 0.06, 1, PAL.yellow, 0.43, 0.12, 0);
        for (let i = 0; i < 2; i++) b.box(0.06, 0.12, 0.06, PAL.steelDark, -0.4 + i * 0.8, -0.12 + 0.12, 0.4);
        break;
      case 'warehouse': {
        pad();
        b.box(2.6, 1.0, 1.6, '#6f9c95');
        b.add(new THREE.CylinderGeometry(0.82, 0.82, 2.7, 14, 1, false, 0, Math.PI), '#d4ddd8', [0, 1.0, 0], [0, 0, Math.PI / 2]);
        b.box(1.0, 0.82, 0.05, '#4d6e69', 0, 0, 0.81); b.box(0.9, 0.05, 0.06, PAL.yellow, 0, 0.85, 0.83);
        for (let i = 0; i < 3; i++) b.box(0.4, 0.3, 0.3, PAL.woodLight, -1.05 + i * 0.25, 0.06, 0.95);
        b.box(0.5, 0.25, 0.04, PAL.yellow, 0.95, 0.6, 0.82);
        break;
      }
      case 'silo':
        pad();
        for (const sx of [-0.45, 0.45]) { b.cyl(0.42, 0.42, 2.1, '#cfd6da', sx, 0.06, -0.1, 14); b.add(new THREE.SphereGeometry(0.42, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#aab6bd', [sx, 2.16, -0.1]); for (let k = 1; k < 4; k++) b.cyl(0.43, 0.43, 0.04, '#9aa6ad', sx, k * 0.5, -0.1, 14); }
        b.box(0.08, 2.0, 0.08, PAL.steelDark, 0, 0.06, 0.55);
        b.box(1.2, 0.06, 0.2, PAL.steelDark, 0, 2.2, -0.1);
        break;
      case 'worker_house':
        pad('#b7c79a');
        b.box(1.5, 0.85, 1.3, PAL.cream);
        b.add(new THREE.ConeGeometry(1.15, 0.7, 4), PAL.roofRed, [0, 1.2, 0], [0, Math.PI / 4, 0], [1, 1, 0.9]);
        b.box(0.3, 0.5, 0.05, PAL.wood, 0, 0, 0.66); b.box(0.28, 0.25, 0.04, PAL.glass, -0.45, 0.4, 0.66); b.box(0.28, 0.25, 0.04, PAL.glass, 0.45, 0.4, 0.66);
        b.box(0.18, 0.5, 0.18, '#8a6a58', 0.45, 1.05, -0.3);
        break;
      case 'research_lab':
        pad();
        b.box(1.6, 0.9, 1.4, PAL.white); b.box(1.62, 0.25, 1.42, PAL.glass, 0, 0.45, 0);
        b.box(1.7, 0.08, 1.5, '#7f9aa6', 0, 0.9, 0);
        b.add(new THREE.SphereGeometry(0.3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#e8eef0', [-0.35, 1.25, -0.2], [0.6, 0, 0.3]);
        b.cyl(0.03, 0.03, 0.4, PAL.steelDark, -0.35, 0.98, -0.2, 6);
        b.cyl(0.02, 0.02, 0.7, PAL.steelDark, 0.55, 0.98, 0.4, 5); b.sphere(0.05, '#e2412f', 0.55, 1.7, 0.4);
        b.box(0.35, 0.5, 0.05, '#4f7f8e', 0.2, 0, 0.71);
        break;
      case 'garage':
        pad('#b9b2a2');
        b.box(1.8, 1.0, 1.6, '#d7cdb6'); b.box(1.9, 0.1, 1.7, PAL.orange, 0, 1.0, 0);
        for (const gx of [-0.45, 0.45]) { b.box(0.7, 0.75, 0.04, '#8b8f93', gx, 0, 0.81); for (let k = 0; k < 5; k++) b.box(0.7, 0.02, 0.05, '#6c7176', gx, 0.1 + k * 0.14, 0.82); }
        break;
      case 'water_tower':
        pad();
        for (const [lx, lz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) b.cyl(0.05, 0.06, 1.6, PAL.steelDark, lx, 0, lz, 6);
        b.box(1.0, 0.05, 0.05, PAL.steelDark, 0, 0.8, -0.5); b.box(1.0, 0.05, 0.05, PAL.steelDark, 0, 0.8, 0.5);
        b.cyl(0.72, 0.72, 0.9, PAL.blue, 0, 1.6, 0, 16); b.cyl(0.74, 0.74, 0.08, '#d9e8ef', 0, 1.95, 0, 16);
        b.cone(0.78, 0.4, '#3b7fae', 0, 2.5, 0, 16);
        b.cyl(0.06, 0.06, 1.6, '#3b7fae', 0, 0, 0, 6);
        break;
      case 'sprinkler':
        b.cyl(0.12, 0.15, 0.08, PAL.concrete, 0, 0, 0, 8); b.cyl(0.035, 0.035, 0.36, PAL.steel, 0, 0.06, 0, 6);
        break;
      case 'auto_planter':
        b.box(0.8, 0.08, 0.8, PAL.steelDark);
        b.box(0.62, 0.42, 0.62, '#e8c23d', 0, 0.12, 0); b.box(0.64, 0.06, 0.64, PAL.dark, 0, 0.53, 0);
        b.cone(0.26, 0.32, '#4e8a3e', 0, 0.58, 0, 8, [Math.PI, 0, 0]);
        b.cyl(0.27, 0.27, 0.06, '#3f7a33', 0, 0.86, 0, 8);
        for (const [wx, wz] of [[-0.34, -0.3], [0.34, -0.3], [-0.34, 0.3], [0.34, 0.3]]) b.cyl(0.1, 0.1, 0.06, PAL.dark, wx, 0.04, wz, 8, [0, 0, Math.PI / 2]);
        break;
      case 'auto_harvester':
        b.box(0.8, 0.08, 0.8, PAL.steelDark);
        b.box(0.66, 0.5, 0.55, '#d4502f', 0, 0.1, -0.08); b.box(0.4, 0.3, 0.35, PAL.glass, -0.05, 0.6, -0.12);
        b.box(0.42, 0.05, 0.37, '#a33a22', -0.05, 0.9, -0.12);
        b.cyl(0.06, 0.06, 0.55, PAL.steel, 0.25, 0.55, -0.25, 6, [0.5, 0, -0.4]);
        break;
      case 'tree': {
        const v = id % 4; const th = 0.4 + v * 0.08;
        b.cyl(0.07, 0.1, th, '#7a5233', 0, 0, 0, 6);
        if (v % 2) { b.cone(0.42, 0.7, PAL.leafDark, 0, th - 0.05, 0, 7); b.cone(0.32, 0.55, '#3d7c38', 0, th + 0.35, 0, 7); }
        else { b.sphere(0.4, '#4f9a3e', 0, th + 0.3, 0, [1, 0.9, 1], 7); b.sphere(0.28, '#62ad4b', 0.15, th + 0.55, 0.08, [1, 1, 1], 6); }
        break;
      }
      case 'flower_bed':
        b.box(0.9, 0.1, 0.9, PAL.wood); b.box(0.82, 0.04, 0.82, PAL.soil, 0, 0.1, 0);
        for (let i = 0; i < 9; i++) { const c = ['#f26d6d', '#f2c14e', '#ffffff', '#c78bf2', '#f29ad8'][i % 5]; b.sphere(0.08, c, ((i % 3) - 1) * 0.25, 0.2, (Math.floor(i / 3) - 1) * 0.25); b.box(0.02, 0.08, 0.02, '#3f8a3c', ((i % 3) - 1) * 0.25, 0.1, (Math.floor(i / 3) - 1) * 0.25); }
        break;
      case 'fence':
        for (const fx of [-0.42, 0.42]) b.box(0.08, 0.45, 0.08, PAL.wood, fx, 0, 0);
        b.box(1, 0.06, 0.05, PAL.woodLight, 0, 0.18, 0); b.box(1, 0.06, 0.05, PAL.woodLight, 0, 0.34, 0);
        break;
      default:
        this.factoryGeo(b, type, w, h);
    }
    return b.build();
  }

  factoryGeo(b, type, w, h) {
    const pad = () => b.box(w - 0.08, 0.06, h - 0.08, PAL.concrete);
    pad();
    const chimney = () => b.cyl(0.13, 0.16, 1.6, '#8a6f62', -w / 2 + 0.45, 0, -h / 2 + 0.45, 8);
    switch (type) {
      case 'composter':
        for (let i = 0; i < 3; i++) { b.box(0.5, 0.45, 0.6, PAL.wood, -0.6 + i * 0.6, 0.06, -0.3); b.box(0.46, 0.06, 0.56, '#5a7a2c', -0.6 + i * 0.6, 0.47, -0.3); }
        b.box(0.6, 0.6, 0.5, '#6d8f4a', 0.3, 0.06, 0.5); b.box(0.65, 0.05, 0.55, '#3f5f2a', 0.3, 0.66, 0.5);
        b.box(0.3, 0.25, 0.25, PAL.woodLight, -0.5, 0.06, 0.55);
        break;
      case 'mill':
        b.cyl(0.55, 0.72, 1.6, '#d8c7a6', 0, 0.06, 0, 10); b.cone(0.68, 0.6, PAL.roofRed, 0, 1.66, 0, 10);
        b.box(0.3, 0.5, 0.05, PAL.wood, 0, 0.06, 0.66); b.box(0.2, 0.2, 0.05, PAL.glass, 0, 0.95, 0.56);
        b.box(0.15, 0.15, 0.15, PAL.wood, 0, 1.78, 0.38);
        break;
      case 'bakery':
        chimney();
        b.box(2.6, 1.0, 1.4, '#c46a4a'); b.box(2.7, 0.1, 1.5, '#7d3f2c', 0, 1.0, 0);
        b.add(new THREE.ConeGeometry(1.0, 0.5, 4), '#7d3f2c', [0.3, 1.35, 0], [0, Math.PI / 4, 0], [1.6, 1, 0.8]);
        for (let i = 0; i < 6; i++) b.box(0.43, 0.06, 0.4, i % 2 ? PAL.white : '#e36b4f', -1.07 + i * 0.43, 0.85, 0.85, [0.35, 0, 0]);
        b.box(0.8, 0.5, 0.04, PAL.glass, -0.6, 0.15, 0.71); b.box(0.35, 0.6, 0.04, PAL.wood, 0.6, 0.06, 0.71);
        break;
      case 'sauce_kitchen':
        chimney();
        b.box(1.2, 0.9, 1.5, '#e8dccb', 0.3, 0.06, 0); b.box(1.25, 0.08, 1.55, '#b23b2f', 0.3, 0.96, 0);
        b.cyl(0.35, 0.35, 0.8, '#c8382c', -0.55, 0.06, 0.35, 12); b.cyl(0.36, 0.36, 0.06, PAL.steel, -0.55, 0.86, 0.35, 12);
        b.box(0.5, 0.06, 0.06, PAL.steel, -0.2, 0.7, 0.35);
        b.box(0.3, 0.5, 0.05, PAL.wood, 0.3, 0.06, 0.76);
        break;
      case 'cow_barn':
        b.box(1.6, 0.9, 1.5, '#a84a3a', -0.6, 0.06, 0);
        b.add(new THREE.CylinderGeometry(0.85, 0.85, 1.6, 4, 1, false, 0, Math.PI), '#6b3328', [-0.6, 0.96, 0], [0, Math.PI / 2, Math.PI / 2], [0.9, 1, 0.75]);
        b.box(0.6, 0.7, 0.05, PAL.white, -0.6, 0.06, 0.76); b.box(0.5, 0.05, 0.06, PAL.wood, -0.6, 0.4, 0.78);
        for (const [fx, fz] of [[0.3, -0.7], [1.4, -0.7], [0.3, 0.7], [1.4, 0.7]]) b.box(0.06, 0.35, 0.06, PAL.wood, fx, 0.06, fz);
        b.box(1.1, 0.04, 0.04, PAL.woodLight, 0.85, 0.3, -0.7); b.box(1.1, 0.04, 0.04, PAL.woodLight, 0.85, 0.3, 0.7); b.box(0.04, 0.04, 1.4, PAL.woodLight, 1.4, 0.3, 0);
        for (const [cx, cz, ry] of [[0.75, -0.2, 0.3], [1.05, 0.35, -0.6]]) {
          b.box(0.42, 0.24, 0.22, PAL.white, cx, 0.22, cz, [0, ry, 0]); b.box(0.15, 0.1, 0.12, '#2b2b2b', cx + 0.05, 0.36, cz, [0, ry, 0]);
          b.box(0.14, 0.14, 0.14, PAL.white, cx + Math.cos(ry) * 0.26, 0.34, cz - Math.sin(ry) * 0.26);
          for (const lx of [-0.13, 0.13]) b.box(0.05, 0.16, 0.05, '#e9e4da', cx + lx * Math.cos(ry), 0.06, cz - lx * Math.sin(ry));
        }
        break;
      case 'cheese_factory':
        chimney();
        b.box(1.3, 1.0, 1.5, '#f0e6c8', 0.25, 0.06, 0); b.box(1.35, 0.08, 1.55, '#d9a521', 0.25, 1.06, 0);
        b.add(new THREE.CylinderGeometry(0.4, 0.4, 0.22, 3), '#f5c842', [0.25, 1.3, 0.2], [0, 0.3, 0]);
        b.cyl(0.25, 0.25, 0.9, '#d0d6da', -0.6, 0.06, 0.45, 12); b.cyl(0.25, 0.25, 0.9, '#d0d6da', -0.6, 0.06, -0.15, 12);
        b.box(0.3, 0.5, 0.05, PAL.wood, 0.25, 0.06, 0.76);
        break;
      case 'jam_factory':
        chimney();
        b.box(1.3, 0.95, 1.5, '#f2d7dc', 0.25, 0.06, 0); b.box(1.35, 0.08, 1.55, '#c23b5a', 0.25, 1.01, 0);
        for (const jz of [-0.3, 0.35]) { b.cyl(0.24, 0.24, 0.6, '#b8233f', -0.6, 0.06, jz, 12); b.cyl(0.26, 0.26, 0.1, '#f2c14e', -0.6, 0.66, jz, 12); }
        b.box(0.3, 0.5, 0.05, PAL.wood, 0.25, 0.06, 0.76);
        break;
      case 'snack_factory':
        chimney();
        b.box(1.3, 0.9, 1.4, '#e9e1cf', 0.25, 0.06, -0.05); b.box(1.35, 0.08, 1.45, '#e08a1e', 0.25, 0.96, -0.05);
        b.cyl(0.28, 0.28, 1.3, '#f2b33d', -0.55, 0.06, 0.4, 10); b.cone(0.3, 0.25, '#c98a1d', -0.55, 1.36, 0.4, 10);
        b.box(0.8, 0.08, 0.25, PAL.steelDark, 0.2, 0.45, 0.78);
        break;
      case 'rice_mill':
        chimney();
        b.box(1.3, 1.1, 1.4, '#d9d2c1', 0.25, 0.06, -0.05); b.box(1.35, 0.08, 1.45, '#5f7f3f', 0.25, 1.16, -0.05);
        b.cone(0.35, 0.5, '#9aa6ad', -0.55, 0.65, 0.4, 8, [Math.PI, 0, 0]); b.cyl(0.36, 0.36, 0.3, '#9aa6ad', -0.55, 1.15, 0.4, 8);
        for (let i = 0; i < 3; i++) b.box(0.25, 0.3, 0.2, '#e7dcc0', 0.0 + i * 0.28, 0.06, 0.82);
        break;
      case 'salad_packer':
        chimney();
        b.box(1.4, 0.8, 1.5, '#cfe8c9', 0.2, 0.06, 0); b.box(1.42, 0.3, 1.52, '#9fd3b5', 0.2, 0.6, 0);
        b.add(new THREE.ConeGeometry(1.05, 0.45, 4), '#e6f3e4', [0.2, 1.08, 0], [0, Math.PI / 4, 0], [0.95, 1, 1.03]);
        for (let i = 0; i < 3; i++) b.box(0.3, 0.2, 0.3, '#5e9e3e', -0.6, 0.06 + i * 0.21, 0.4);
        break;
    }
  }

  // ---------- Kendaraan (karakter manusia ada di CharacterRig.js) ----------
  truckGeometry() {
    return this.cached('truck', () => {
      const b = new PartBuilder();
      b.box(0.36, 0.1, 0.8, PAL.dark, 0, 0.08, 0);
      b.box(0.38, 0.3, 0.26, '#2f7fae', 0, 0.16, 0.24); b.box(0.34, 0.12, 0.02, PAL.glass, 0, 0.3, 0.375);
      b.box(0.4, 0.05, 0.5, '#d9cdb0', 0, 0.18, -0.13);
      b.box(0.03, 0.12, 0.5, '#bfae86', -0.19, 0.22, -0.13); b.box(0.03, 0.12, 0.5, '#bfae86', 0.19, 0.22, -0.13);
      for (const [wx, wz] of [[-0.19, 0.25], [0.19, 0.25], [-0.19, -0.25], [0.19, -0.25]]) b.cyl(0.08, 0.08, 0.06, '#222', wx, 0.0, wz, 8, [0, 0, Math.PI / 2]);
      return b.build();
    });
  }
  truckCargoGeometry() { return this.cached('cargo', () => new PartBuilder().box(0.14, 0.12, 0.14, PAL.woodLight, -0.08, 0.23, -0.02).box(0.14, 0.12, 0.14, '#c79a5c', 0.08, 0.23, -0.02).box(0.14, 0.12, 0.14, '#c79a5c', 0, 0.23, -0.25).build()); }

  // ---------- Lingkungan ----------
  rockGeometry() { return this.cached('rock', () => new PartBuilder().add(new THREE.DodecahedronGeometry(0.25), '#9a9890', [0, 0.12, 0], [0.3, 0.5, 0], [1.2, 0.7, 1]).build()); }
  cloudGeometry() { return this.cached('cloud', () => new PartBuilder().sphere(1, '#ffffff', 0, 0, 0, [1.6, 0.6, 1]).sphere(0.8, '#ffffff', 1.1, 0.2, 0.2, [1.3, 0.6, 1]).sphere(0.7, '#f4f4f4', -1.2, 0.1, -0.2, [1.2, 0.5, 1]).build()); }
  hillGeometry() { return this.cached('hill', () => new PartBuilder().add(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), PAL.grassDark).build()); }
}
