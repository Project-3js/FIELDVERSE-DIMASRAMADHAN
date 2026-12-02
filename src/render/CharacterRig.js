import * as THREE from 'three';
import { PartBuilder } from './geometry.js';
import { HAT_COLORS } from '../data/characters.js';

// Karakter manusia stylized low poly dengan sendi (pinggul, kaki, badan, kepala, lengan)
// dan animasi prosedural: idle, walk, run, carry, lift, plant, water, harvest, operate, factory.
// Model sepenuhnya original, dibangun dari primitif Three.js.

const SHOE = '#4a3326';
const DARK = '#1f1a17';
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

function mesh(builder) {
  const m = new THREE.Mesh(builder.build(), mat);
  m.castShadow = true; m.receiveShadow = false;
  return m;
}

export class CharacterRig {
  // look: hasil resolveLook() — { skin, hair, hairStyle, pants, buildData, outfit:{style,primary,secondary}, hat }
  constructor(look, { manager = false } = {}) {
    this.look = look; this.manager = manager;
    const B = look.buildData || { w: 1, h: 1, belly: 0 };
    const W = B.w, H = B.h;
    this.root = new THREE.Group();
    this.root.scale.setScalar(manager ? 1.3 : 1.2); // sedikit diperbesar agar terbaca dari kamera isometrik
    this.body = new THREE.Group(); this.root.add(this.body);
    this.body.scale.set(1, H, 1);
    const o = look.outfit;
    const full = o.style === 'overalls' || o.style === 'jumpsuit';
    const pants = full ? o.primary : look.pants;
    const shirt = { overalls: '#e8d9b8', vest: '#efe1bf', apron: '#f4f1e8', jumpsuit: o.primary, tshirt: o.primary, shirt: o.primary, dress: o.primary, manager: '#f4f1e8' }[o.style] || '#efe1bf';
    const sleeve = o.style === 'manager' ? o.primary : shirt;

    // --- pinggul & kaki ---
    this.hips = new THREE.Group(); this.hips.position.y = 0.27; this.body.add(this.hips);
    const leg = () => new PartBuilder()
      .box(0.075 * W, 0.22, 0.085, pants, 0, -0.24, 0)
      .box(0.086 * W, 0.05, 0.125, SHOE, 0, -0.27, 0.018);
    this.legL = new THREE.Group(); this.legL.position.x = -0.052 * W; this.legL.add(mesh(leg()));
    this.legR = new THREE.Group(); this.legR.position.x = 0.052 * W; this.legR.add(mesh(leg()));
    this.hips.add(this.legL, this.legR);
    if (o.style === 'dress') { // rok/gamis: menempel di pinggul agar tidak ikut berayun dengan kaki
      this.hips.add(mesh(new PartBuilder().cyl(0.105 * W, 0.15 * W, 0.2, o.primary, 0, -0.2, 0, 10).cyl(0.152 * W, 0.152 * W, 0.02, o.secondary, 0, -0.205, 0, 10)));
    }

    // --- badan & pakaian ---
    this.torso = new THREE.Group(); this.hips.add(this.torso);
    const t = new PartBuilder();
    t.box(0.2 * W, 0.24, 0.13, shirt, 0, -0.01, 0);
    if (B.belly) t.sphere(0.09 * W, shirt, 0, 0.07, 0.04, [1, 0.9, 0.7]);
    switch (o.style) {
      case 'shirt': // kemeja berkerah
        t.box(0.12 * W, 0.035, 0.14, o.secondary, 0, 0.2, 0);
        t.box(0.012, 0.2, 0.004, o.secondary, 0, 0.0, 0.067);
        for (let i = 0; i < 3; i++) t.box(0.014, 0.014, 0.006, '#f4f1e8', 0.018, 0.03 + i * 0.06, 0.068);
        t.box(0.05, 0.035, 0.006, o.secondary, -0.055 * W, 0.12, 0.067); // saku
        break;
      case 'dress':
        t.box(0.212 * W, 0.03, 0.142, o.secondary, 0, -0.015, 0); // sabuk
        t.box(0.08, 0.04, 0.006, o.secondary, 0, 0.19, 0.066);  // kerah
        break;
      case 'overalls':
        t.box(0.206 * W, 0.08, 0.136, o.primary, 0, -0.015, 0);              // pinggang overall
        t.box(0.14 * W, 0.12, 0.02, o.primary, 0, 0.06, 0.066);              // kantong dada (bib)
        t.box(0.05, 0.04, 0.012, o.secondary, 0, 0.1, 0.078);                // saku
        t.box(0.025, 0.12, 0.012, o.primary, -0.06 * W, 0.12, 0.068).box(0.025, 0.12, 0.012, o.primary, 0.06 * W, 0.12, 0.068);
        t.box(0.025, 0.12, 0.012, o.primary, -0.06 * W, 0.08, -0.068).box(0.025, 0.12, 0.012, o.primary, 0.06 * W, 0.08, -0.068);
        break;
      case 'vest':
        t.box(0.212 * W, 0.2, 0.142, o.primary, 0, 0.02, 0);
        t.box(0.214 * W, 0.022, 0.146, '#f4f1e8', 0, 0.09, 0).box(0.214 * W, 0.022, 0.146, '#f4f1e8', 0, 0.04, 0);
        t.box(0.02, 0.2, 0.15, shirt, 0, 0.02, 0.0);                          // bukaan depan
        break;
      case 'apron':
        t.box(0.17 * W, 0.3, 0.02, o.primary, 0, -0.09, 0.07);
        t.box(0.02, 0.1, 0.01, o.primary, -0.05, 0.19, 0.072).box(0.02, 0.1, 0.01, o.primary, 0.05, 0.19, 0.072);
        t.box(0.215 * W, 0.02, 0.14, o.primary, 0, 0.05, 0);                  // tali pinggang
        break;
      case 'jumpsuit':
        t.box(0.206 * W, 0.03, 0.136, DARK, 0, 0.01, 0);                      // sabuk
        t.box(0.05, 0.05, 0.012, '#f2b33d', 0.05 * W, 0.13, 0.068);           // badge
        t.box(0.1 * W, 0.03, 0.135, '#f4f1e8', 0, 0.19, 0);                   // kerah
        break;
      case 'manager':
        t.box(0.075 * W, 0.24, 0.14, o.primary, -0.065 * W, -0.01, 0).box(0.075 * W, 0.24, 0.14, o.primary, 0.065 * W, -0.01, 0);
        t.box(0.21 * W, 0.24, 0.07, o.primary, 0, -0.01, -0.035);             // punggung jaket
        t.box(0.03, 0.13, 0.012, o.secondary, 0, 0.07, 0.071);                // dasi emas
        t.box(0.04, 0.03, 0.012, o.secondary, -0.07 * W, 0.15, 0.072);        // emblem
        break;
    }
    this.torso.add(mesh(t));

    // --- kepala ---
    this.head = new THREE.Group(); this.head.position.y = 0.23; this.torso.add(this.head);
    const h = new PartBuilder();
    h.cyl(0.03, 0.035, 0.04, look.skin, 0, 0, 0, 6);
    h.sphere(0.085, look.skin, 0, 0.115, 0, [1, 1.05, 1], 10);
    h.box(0.018, 0.022, 0.01, DARK, -0.03, 0.12, 0.08).box(0.018, 0.022, 0.01, DARK, 0.03, 0.12, 0.08);
    h.box(0.02, 0.025, 0.02, look.skin, 0, 0.095, 0.085);
    h.box(0.035, 0.008, 0.008, '#9a5a44', 0, 0.072, 0.08);
    if (look.hairStyle !== 'bald' && look.hat !== 'hijab') {
      h.add(new THREE.SphereGeometry(0.09, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), look.hair, [0, 0.125, -0.008]);
      if (look.hairStyle === 'bun') h.sphere(0.04, look.hair, 0, 0.2, -0.06);
      if (look.hairStyle === 'long') h.box(0.15, 0.13, 0.04, look.hair, 0, 0.04, -0.07);
    }
    const hc = look.hatColor || HAT_COLORS[look.hat];
    switch (look.hat) {
      case 'straw': h.cyl(0.17, 0.17, 0.014, hc, 0, 0.165, 0, 12).cyl(0.075, 0.09, 0.07, hc, 0, 0.17, 0, 10).cyl(0.091, 0.091, 0.016, '#b5523b', 0, 0.175, 0, 10); break;
      case 'cap': h.add(new THREE.SphereGeometry(0.092, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), look.outfit.primary, [0, 0.15, 0]).box(0.12, 0.012, 0.09, look.outfit.primary, 0, 0.15, 0.09); break;
      case 'bandana': h.add(new THREE.SphereGeometry(0.093, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.45), hc, [0, 0.13, 0]).sphere(0.03, hc, 0, 0.13, -0.095); break;
      case 'hardhat': h.add(new THREE.SphereGeometry(0.1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), hc, [0, 0.15, 0]).cyl(0.12, 0.12, 0.014, hc, 0, 0.148, 0.01, 12).box(0.03, 0.06, 0.012, '#d9a521', 0, 0.18, 0.09); break;
      case 'peci': h.cyl(0.088, 0.09, 0.055, hc, 0, 0.16, -0.005, 12); break;
      case 'hijab': // kerudung menutupi kepala, leher, dan bahu
        h.add(new THREE.SphereGeometry(0.097, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), hc, [0, 0.12, -0.004], [0, 0, 0], [1, 1.08, 1.02]);
        h.add(new THREE.CylinderGeometry(0.075, 0.13, 0.09, 12, 1, true), hc, [0, 0.02, -0.005]);
        h.box(0.15, 0.1, 0.03, hc, 0, 0.03, -0.07);
        break;
      case 'manager': h.add(new THREE.SphereGeometry(0.093, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), hc, [0, 0.15, 0]).box(0.13, 0.014, 0.1, hc, 0, 0.15, 0.095).box(0.04, 0.03, 0.01, '#f2b33d', 0, 0.2, 0.088); break;
    }
    this.head.add(mesh(h));

    // --- lengan ---
    const arm = () => new PartBuilder()
      .box(0.062, 0.11, 0.07, sleeve, 0, -0.11, 0)
      .box(0.05, 0.1, 0.058, look.skin, 0, -0.2, 0)
      .sphere(0.032, look.skin, 0, -0.215, 0, [1, 1, 1], 6);
    const sx = 0.1 * W + 0.033;
    this.armL = new THREE.Group(); this.armL.position.set(-sx, 0.21, 0); this.armL.add(mesh(arm()));
    this.armR = new THREE.Group(); this.armR.position.set(sx, 0.21, 0); this.armR.add(mesh(arm()));
    this.torso.add(this.armL, this.armR);

    // --- properti (alat kerja) ---
    this.props = {};
    const hand = (g) => { g.position.y = -0.23; this.armR.add(g); g.visible = false; return g; };
    this.props.can = hand(new THREE.Group());
    this.props.can.add(mesh(new PartBuilder().cyl(0.045, 0.05, 0.08, '#3f8f9a', 0, -0.06, 0.03, 8).box(0.016, 0.016, 0.1, '#3f8f9a', 0, -0.03, 0.1, [0.5, 0, 0]).box(0.012, 0.06, 0.012, '#2f6f7a', 0, -0.0, 0.03)));
    this.drops = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.02), new THREE.MeshBasicMaterial({ color: '#7fc6e4', transparent: true, opacity: 0.8 }));
    this.drops.position.set(0, -0.12, 0.16); this.props.can.add(this.drops);
    this.props.trowel = hand(new THREE.Group());
    this.props.trowel.add(mesh(new PartBuilder().box(0.015, 0.08, 0.015, '#8c5a35', 0, -0.05, 0).box(0.04, 0.05, 0.01, '#9aa6ad', 0, -0.1, 0)));
    this.props.wrench = hand(new THREE.Group());
    this.props.wrench.add(mesh(new PartBuilder().box(0.018, 0.11, 0.012, '#9aa6ad', 0, -0.08, 0.02).box(0.045, 0.025, 0.012, '#9aa6ad', 0, -0.13, 0.02)));
    this.props.clipboard = hand(new THREE.Group());
    this.props.clipboard.add(mesh(new PartBuilder().box(0.08, 0.11, 0.01, '#8c5a35', 0, -0.06, 0.04).box(0.065, 0.08, 0.004, '#f4f1e8', 0, -0.05, 0.047)));
    this.crate = new THREE.Group();
    this.crate.add(mesh(new PartBuilder().box(0.2, 0.13, 0.15, '#b98352').box(0.21, 0.02, 0.16, '#8c5a35', 0, 0.13, 0).box(0.21, 0.02, 0.16, '#8c5a35', 0, 0.0, 0)));
    this.crate.position.set(0, -0.04, 0.17); this.crate.visible = false; this.torso.add(this.crate);

    this.joints = [this.hips, this.legL, this.legR, this.torso, this.head, this.armL, this.armR];

    // --- LOD jauh: satu mesh statis (1 draw call) untuk warga yang jauh dari kamera ---
    const lo = new PartBuilder();
    lo.box(0.18 * W, 0.27, 0.1, o.style === 'dress' ? o.primary : pants, 0, 0, 0);
    lo.box(0.22 * W, 0.26, 0.13, shirt, 0, 0.27, 0);
    lo.sphere(0.09, look.skin, 0, 0.64, 0, [1, 1.05, 1], 6);
    if (look.hat && look.hat !== 'none') lo.box(0.17, 0.06, 0.17, hc || shirt, 0, 0.7, 0);
    else if (look.hairStyle !== 'bald') lo.box(0.17, 0.05, 0.17, look.hair, 0, 0.7, -0.01);
    this.low = mesh(lo); this.low.scale.y = H; this.low.visible = false; this.low.castShadow = false; this.root.add(this.low);
    this.lod = false;
    this.anim = 'idle'; this.phase = Math.random() * 10;
  }

  setCarrying(v) { this.crate.visible = v; }

  // Hitung pose target untuk animasi lalu haluskan transisinya
  update(dt, anim, carrying = false) {
    this.anim = anim;
    const s = dt / 1000; this.phase += s;
    const t = this.phase;
    const P = { hipsY: 0.27, bodyY: 0, legL: 0, legR: 0, torsoX: 0, headX: 0, headY: 0, armLx: 0, armRx: 0, armLz: 0.06, armRz: -0.06 };
    let prop = this.manager ? 'clipboard' : null;
    let crate = carrying;
    switch (anim) {
      case 'walk': case 'carry': {
        const w = Math.sin(t * 9);
        P.legL = w * 0.6; P.legR = -w * 0.6; P.bodyY = Math.abs(Math.cos(t * 9)) * 0.02;
        if (anim === 'carry' || carrying) { P.armLx = P.armRx = -1.25; crate = true; prop = null; }
        else { P.armLx = -w * 0.5; P.armRx = w * 0.5; }
        break;
      }
      case 'run': {
        const w = Math.sin(t * 14);
        P.legL = w * 1.0; P.legR = -w * 1.0; P.bodyY = Math.abs(Math.cos(t * 14)) * 0.045; P.torsoX = 0.22;
        if (carrying) { P.armLx = P.armRx = -1.25; crate = true; prop = null; } else { P.armLx = -w * 0.9; P.armRx = w * 0.9; }
        break;
      }
      case 'lift': // memuat / menyetor barang
        P.torsoX = 0.35 + Math.sin(t * 5) * 0.15; P.armLx = P.armRx = -1.1; P.hipsY = 0.25; crate = true; prop = null;
        break;
      case 'plant': // berjongkok dan menggali
        P.hipsY = 0.19; P.legL = -0.9; P.legR = -0.5; P.torsoX = 0.65; P.headX = -0.2;
        P.armRx = -0.9 + Math.sin(t * 8) * 0.45; P.armLx = -0.5; prop = 'trowel'; crate = false;
        break;
      case 'water': // menyiram dengan gembor
        P.torsoX = 0.12; P.armRx = -1.05 + Math.sin(t * 2) * 0.08; P.armLx = 0.1; P.headX = 0.25;
        prop = 'can'; crate = false;
        break;
      case 'harvest': // membungkuk memetik bergantian
        P.hipsY = 0.25; P.legL = -0.15; P.legR = -0.15; P.torsoX = 0.75; P.headX = -0.1;
        P.armLx = -1.25 + Math.sin(t * 6) * 0.35; P.armRx = -1.25 - Math.sin(t * 6) * 0.35; crate = false; prop = null;
        break;
      case 'operate': // memperbaiki / mengoperasikan mesin
        P.torsoX = 0.35; P.armLx = -1.2; P.armRx = -1.35 + Math.sin(t * 14) * 0.25; P.headX = 0.1;
        prop = 'wrench'; crate = false;
        break;
      case 'factory': // bekerja di panel pabrik
        P.torsoX = 0.06; P.headX = 0.2; P.headY = Math.sin(t * 0.8) * 0.25;
        P.armLx = -1.45 + Math.sin(t * 4) * 0.3; P.armRx = -1.45 - Math.sin(t * 4 + 1) * 0.3; P.armLz = 0.25; P.armRz = -0.25;
        crate = false; prop = null;
        break;
      case 'talk': // mengobrol: tangan bergerak, kepala mengangguk
        P.headX = Math.sin(t * 3) * 0.12; P.headY = Math.sin(t * 0.7) * 0.15;
        P.armRx = -0.5 + Math.sin(t * 5) * 0.35; P.armLx = -0.2 + Math.sin(t * 3.3 + 1) * 0.2; P.armRz = -0.25;
        crate = false; prop = null; break;
      case 'sit': // duduk di bangku
        P.hipsY = 0.2; P.legL = -1.45; P.legR = -1.45; P.torsoX = -0.05; P.headY = Math.sin(t * 0.4) * 0.3;
        P.armLx = -0.6; P.armRx = -0.6; crate = false; prop = null; break;
      case 'shop': // memilih barang di kios
        P.torsoX = 0.18; P.headX = 0.25; P.headY = Math.sin(t * 0.9) * 0.3;
        P.armRx = -1.0 + Math.sin(t * 2.5) * 0.25; P.armLx = -0.3; crate = false; prop = null; break;
      case 'merchant': // pedagang di belakang meja
        P.torsoX = 0.1; P.headY = Math.sin(t * 0.6) * 0.45;
        P.armLx = -0.9; P.armRx = -0.9 + Math.max(0, Math.sin(t * 1.7)) * -0.6; crate = false; prop = null; break;
      case 'wave': // melambai ke Manajer
        P.armRz = -2.7 + Math.sin(t * 12) * 0.35; P.armRx = -0.1; P.headX = -0.1; crate = false; prop = null; break;
      default: { // idle: bernapas, melihat sekitar
        const b = Math.sin(t * 2);
        P.headY = Math.sin(t * 0.45) * 0.35; P.armLz = 0.07 + b * 0.02; P.armRz = -0.07 - b * 0.02;
        if (carrying) { P.armLx = P.armRx = -1.25; crate = true; prop = null; }
        else if (this.manager) P.armRx = -0.7;
        this.torso.scale.y = 1 + b * 0.012;
      }
    }
    if (anim !== 'idle') this.torso.scale.y = 1;
    // Penghalusan transisi antar pose
    const k = Math.min(1, dt / 90);
    const L = (o, key, v) => { o[key] += (v - o[key]) * k; };
    L(this.hips.position, 'y', P.hipsY);
    L(this.body.position, 'y', P.bodyY);
    L(this.legL.rotation, 'x', P.legL); L(this.legR.rotation, 'x', P.legR);
    L(this.torso.rotation, 'x', P.torsoX);
    L(this.head.rotation, 'x', P.headX); L(this.head.rotation, 'y', P.headY);
    L(this.armL.rotation, 'x', P.armLx); L(this.armR.rotation, 'x', P.armRx);
    L(this.armL.rotation, 'z', P.armLz); L(this.armR.rotation, 'z', P.armRz);
    for (const [name, g] of Object.entries(this.props)) g.visible = name === prop;
    if (prop === 'can') { this.props.can.rotation.x = 0.35 + Math.sin(t * 3) * 0.15; this.drops.visible = Math.sin(t * 20) > -0.3; }
    this.crate.visible = crate;
  }

  // Ganti tampilan detail ↔ LOD jauh
  setLOD(low) {
    if (this.lod === low) return; this.lod = low;
    this.body.visible = !low; this.low.visible = low;
  }
  setShadow(on) { if (this._shadow === on) return; this._shadow = on; this.body.traverse((o) => { if (o.isMesh) o.castShadow = on; }); }

  dispose() { this.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
}
