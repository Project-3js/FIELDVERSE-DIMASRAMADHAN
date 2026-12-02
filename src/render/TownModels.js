import * as THREE from 'three';
import { PartBuilder } from './geometry.js';

// Model 3D original untuk Desa Fieldverse & kendaraan. Semua dibangun dari primitif (low poly).
// Setiap fungsi mengembalikan { geo, glow } — glow = geometri jendela/lampu yang menyala malam hari.

const C = {
  concrete: '#cfc8b8', concreteDark: '#a39b89', wood: '#8c5a35', woodDark: '#6a4227', woodLight: '#b98352',
  roofRed: '#b5523b', roofDark: '#5a3a2c', roofTeal: '#2f6f6a', roofGreen: '#4f7a3a', cream: '#efe1bf', white: '#f4f1e8',
  steel: '#9aa6ad', steelDark: '#5f6b73', dark: '#2b2622', yellow: '#f2b33d', glass: '#7fb2c8',
};

const glowQuad = (b, w, h, x, y, z, ry = 0) => b.add(new THREE.PlaneGeometry(w, h), '#ffffff', [x, y, z], [0, ry, 0]);

// Pendopo pasar tradisional dengan atap bertingkat
export function marketHall(w, d) {
  const b = new PartBuilder(); const gl = new PartBuilder();
  b.box(w - 0.1, 0.12, d - 0.1, C.concrete);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const x = -w / 2 + 0.4 + i * (w - 0.8) / 3, z = -d / 2 + 0.4 + j * (d - 0.8) / 2;
    b.cyl(0.08, 0.09, 1.5, C.woodDark, x, 0.12, z, 8);
  }
  b.add(new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.25, 0.9, 4), C.roofRed, [0, 2.05, 0], [0, Math.PI / 4, 0], [w / Math.hypot(w, d) * 1.05, 1, d / Math.hypot(w, d) * 1.05]);
  b.box(w * 0.42, 0.35, d * 0.42, C.cream, 0, 2.35, 0);
  b.add(new THREE.ConeGeometry(Math.hypot(w, d) / 4, 0.7, 4), C.roofDark, [0, 3.05, 0], [0, Math.PI / 4, 0], [w / Math.hypot(w, d) * 1.1, 1, d / Math.hypot(w, d) * 1.1]);
  b.box(w + 0.3, 0.06, d + 0.3, C.woodDark, 0, 1.62, 0);
  // meja dagangan di dalam
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + 1.1 + i * (w - 2.2) / 2;
    b.box(1.1, 0.5, 0.7, C.woodLight, x, 0.12, -0.4);
    const cols = ['#e2793a', '#4f9a3e', '#d9483b', '#f2b33d', '#8fd16a'];
    for (let k = 0; k < 5; k++) b.sphere(0.09, cols[(i + k) % 5], x - 0.4 + k * 0.2, 0.7, -0.4 + (k % 2) * 0.15);
  }
  b.box(1.4, 0.5, 0.6, C.woodLight, 0, 0.12, d / 2 - 0.9); // meja grosir depan
  for (let k = 0; k < 4; k++) b.box(0.28, 0.2, 0.22, k % 2 ? '#c79a5c' : C.woodLight, -0.45 + k * 0.3, 0.62, d / 2 - 0.9);
  glowQuad(gl, 0.5, 0.25, -w / 2 + 0.4, 1.4, d / 2 - 0.35); glowQuad(gl, 0.5, 0.25, w / 2 - 0.4, 1.4, d / 2 - 0.35);
  return { geo: b.build(), glow: gl.build() };
}

// Kios: meja, tiang, kanopi bergaris
export function stall(color) {
  const b = new PartBuilder();
  b.box(1.8, 0.6, 0.6, C.woodLight, 0, 0, 0.05);
  b.box(1.85, 0.05, 0.65, C.wood, 0, 0.6, 0.05);
  for (const x of [-0.85, 0.85]) for (const z of [-0.35, 0.4]) b.box(0.06, 1.35, 0.06, C.woodDark, x, 0, z);
  for (let i = 0; i < 6; i++) b.box(0.32, 0.04, 1.0, i % 2 ? C.white : color, -0.8 + i * 0.32, 1.38, 0.05, [0.28, 0, 0]);
  b.box(1.9, 0.12, 0.04, color, 0, 1.2, 0.55);
  const goods = { '#4f9a3e': ['#7cc24f', '#ee8a2c', '#e2412f', '#f3c63b'], '#d9a521': ['#e6cf6e', '#d9b44a', '#f4f1e8', '#e8d9b8'], '#d9483b': ['#e0303f', '#c22a3f', '#e0303f', '#b8233f'], '#3b7fae': ['#d9a25a', '#c8382c', '#f4f1e8', '#f5c842'] }[color] || ['#e2793a', '#7cc24f', '#f2b33d', '#d9483b'];
  for (let i = 0; i < 4; i++) {
    const x = -0.62 + i * 0.42;
    b.box(0.34, 0.12, 0.3, C.woodDark, x, 0.65, 0.12);
    for (let k = 0; k < 3; k++) b.sphere(0.065, goods[i], x - 0.08 + k * 0.08, 0.8, 0.12 + (k % 2) * 0.05);
  }
  return { geo: b.build(), glow: null };
}

// Dermaga bongkar muat
export function dock(w, d) {
  const b = new PartBuilder();
  b.box(w - 0.1, 0.45, d - 0.1, C.concreteDark);
  b.box(w - 0.1, 0.06, 0.12, C.yellow, 0, 0.45, d / 2 - 0.12);
  for (let i = 0; i < 5; i++) b.box(0.18, 0.06, 0.12, i % 2 ? C.dark : C.yellow, -w / 2 + 0.4 + i * 0.7, 0.2, d / 2 - 0.02);
  const stack = (x, z, n) => { for (let k = 0; k < n; k++) b.box(0.45, 0.32, 0.45, k % 2 ? '#c79a5c' : C.woodLight, x, 0.45 + k * 0.33, z); };
  stack(-1.1, -1.0, 3); stack(-0.55, -1.0, 2); stack(-1.1, -0.45, 1); stack(1.0, -0.9, 2);
  b.box(0.9, 0.1, 0.7, C.wood, 0.9, 0.45, 0.2); // palet
  for (let k = 0; k < 4; k++) b.box(0.25, 0.2, 0.25, '#e8d9b8', 0.68 + (k % 2) * 0.42, 0.55, 0.05 + Math.floor(k / 2) * 0.3);
  // derek kecil
  b.box(0.12, 2.0, 0.12, C.steelDark, w / 2 - 0.3, 0.45, -d / 2 + 0.3);
  b.box(1.4, 0.1, 0.1, C.yellow, w / 2 - 0.9, 2.4, -d / 2 + 0.3);
  b.box(0.02, 0.6, 0.02, C.dark, w / 2 - 1.4, 1.8, -d / 2 + 0.3);
  return { geo: b.build(), glow: null };
}

// Dealer kendaraan: ruang pamer kaca
export function dealer(w, d) {
  const b = new PartBuilder(); const gl = new PartBuilder();
  b.box(w - 0.1, 0.08, d - 0.1, C.concrete);
  b.box(w - 0.4, 1.4, d - 0.6, '#e8e2d6', 0, 0.08, -0.1);
  b.box(w - 0.2, 0.18, d - 0.3, '#e2793a', 0, 1.48, -0.05);
  b.box(w - 0.8, 0.9, 0.04, C.glass, 0, 0.2, d / 2 - 0.39);
  b.box(0.6, 0.8, 0.05, C.steelDark, w / 2 - 0.7, 0.08, d / 2 - 0.37);
  b.box(1.4, 0.35, 0.06, '#e2793a', -0.6, 1.95, d / 2 - 0.5);
  glowQuad(gl, w - 0.9, 0.85, 0, 0.65, d / 2 - 0.36);
  return { geo: b.build(), glow: gl.build() };
}

// Rumah warga (4 gaya). Pintu menghadap +z (diputar untuk baris seberang).
export function house(style, w, d) {
  const b = new PartBuilder(); const gl = new PartBuilder();
  const wall = ['#efe1bf', '#9a6a45', '#5f9ea0', '#a8c686'][style];
  const roof = [C.roofRed, C.roofDark, '#3a4a52', C.roofGreen][style];
  const hw = w - 0.7, hd = d - 1.4; // badan rumah (halaman depan)
  const zc = -0.5;
  b.box(w - 0.05, 0.03, d - 0.05, '#8fbf5a'); // halaman
  if (style === 1) { // rumah panggung kayu
    for (const x of [-hw / 2 + 0.1, hw / 2 - 0.1]) for (const z of [zc - hd / 2 + 0.1, zc + hd / 2 - 0.1]) b.box(0.1, 0.35, 0.1, C.woodDark, x, 0, z);
    b.box(hw, 1.0, hd, wall, 0, 0.35, zc);
    for (let k = 0; k < 4; k++) b.box(hw + 0.01, 0.025, hd + 0.01, C.woodDark, 0, 0.5 + k * 0.22, zc);
    b.add(new THREE.CylinderGeometry(0.95, 0.95, hd + 0.3, 3, 1), roof, [0, 1.75, zc], [Math.PI / 2, 0, 0], [hw / 1.45, 1, 0.55]);
    b.box(0.5, 0.06, 0.6, C.woodLight, 0, 0.3, zc + hd / 2 + 0.3); // teras
    b.box(0.5, 0.06, 0.25, C.woodLight, 0, 0.15, zc + hd / 2 + 0.7);
    b.box(0.32, 0.6, 0.04, C.woodDark, 0, 0.35, zc + hd / 2 + 0.01);
    glowQuad(gl, 0.32, 0.24, -hw / 2 + 0.4, 0.95, zc + hd / 2 + 0.02); glowQuad(gl, 0.32, 0.24, hw / 2 - 0.4, 0.95, zc + hd / 2 + 0.02);
  } else if (style === 2) { // rumah modern atap datar dengan balkon
    b.box(hw, 1.7, hd, wall, 0, 0.03, zc);
    b.box(hw + 0.12, 0.1, hd + 0.12, '#2f3d4f', 0, 1.73, zc);
    b.box(hw * 0.6, 0.06, 0.45, '#e8e2d6', hw * 0.15, 0.95, zc + hd / 2 + 0.2);
    b.box(hw * 0.6, 0.25, 0.03, C.steel, hw * 0.15, 1.01, zc + hd / 2 + 0.42);
    b.box(0.34, 0.65, 0.04, C.woodDark, -hw / 2 + 0.45, 0.03, zc + hd / 2 + 0.01);
    glowQuad(gl, 0.7, 0.32, hw * 0.15, 1.35, zc + hd / 2 + 0.02); glowQuad(gl, 0.4, 0.3, hw / 2 - 0.4, 0.45, zc + hd / 2 + 0.02);
  } else { // 0: rumah pelana klasik, 3: limasan dengan teras
    b.box(hw, 1.05, hd, wall, 0, 0.03, zc);
    if (style === 0) b.add(new THREE.CylinderGeometry(0.85, 0.85, hw + 0.2, 3, 1), roof, [0, 1.38, zc], [0, 0, Math.PI / 2], [1, 1, hd / 1.3]);
    else {
      b.add(new THREE.ConeGeometry(1, 0.75, 4), roof, [0, 1.45, zc], [0, Math.PI / 4, 0], [hw / 1.25, 1, hd / 1.25]);
      b.box(hw, 0.06, 0.6, C.woodLight, 0, 0.9, zc + hd / 2 + 0.3);
      for (const x of [-hw / 2 + 0.1, hw / 2 - 0.1]) b.box(0.07, 0.9, 0.07, C.woodDark, x, 0.03, zc + hd / 2 + 0.55);
    }
    b.box(0.34, 0.62, 0.04, style === 0 ? C.wood : '#5a3a2c', 0, 0.03, zc + hd / 2 + 0.01);
    if (style === 0) b.box(0.18, 0.4, 0.18, '#8a6a58', hw / 2 - 0.35, 1.25, zc - 0.2);
    glowQuad(gl, 0.34, 0.28, -hw / 2 + 0.45, 0.55, zc + hd / 2 + 0.02); glowQuad(gl, 0.34, 0.28, hw / 2 - 0.45, 0.55, zc + hd / 2 + 0.02);
  }
  // pagar & pot bunga halaman
  for (let i = 0; i < 6; i++) b.box(0.05, 0.28, 0.05, C.white, -w / 2 + 0.15 + i * 0.25, 0.03, d / 2 - 0.1);
  for (let i = 0; i < 6; i++) b.box(0.05, 0.28, 0.05, C.white, w / 2 - 0.15 - i * 0.25, 0.03, d / 2 - 0.1);
  b.box(1.4, 0.04, 0.03, C.white, -w / 2 + 0.75, 0.22, d / 2 - 0.1); b.box(1.4, 0.04, 0.03, C.white, w / 2 - 0.75, 0.22, d / 2 - 0.1);
  for (const x of [-w / 2 + 0.35, w / 2 - 0.35]) { b.cyl(0.1, 0.08, 0.15, '#b5523b', x, 0.03, d / 2 - 0.45, 8); b.sphere(0.12, ['#f26d6d', '#f2c14e', '#c78bf2'][style % 3], x, 0.25, d / 2 - 0.45); }
  return { geo: b.build(), glow: gl.build() };
}

export function fountain() {
  const b = new PartBuilder();
  b.cyl(0.95, 1.0, 0.3, '#bdb6a6', 0, 0, 0, 16);
  b.cyl(0.85, 0.85, 0.05, '#5aaed6', 0, 0.26, 0, 16);
  b.cyl(0.12, 0.16, 0.8, '#bdb6a6', 0, 0.3, 0, 8);
  b.cyl(0.35, 0.3, 0.1, '#bdb6a6', 0, 1.05, 0, 12);
  b.cyl(0.3, 0.3, 0.03, '#7fc6e4', 0, 1.13, 0, 12);
  b.sphere(0.12, '#bfe9ff', 0, 1.3, 0, [1, 1.5, 1], 8);
  return { geo: b.build(), glow: null };
}

export function bench() {
  const b = new PartBuilder();
  b.box(0.9, 0.05, 0.3, C.woodLight, 0, 0.2, 0);
  b.box(0.9, 0.25, 0.04, C.woodLight, 0, 0.27, -0.15, [-0.15, 0, 0]);
  for (const x of [-0.38, 0.38]) b.box(0.05, 0.2, 0.28, C.steelDark, x, 0, 0);
  return b.build();
}

export function lampPost() {
  return new PartBuilder().cyl(0.04, 0.05, 1.6, '#3a3f44', 0, 0, 0, 6).box(0.25, 0.04, 0.04, '#3a3f44', 0.1, 1.55, 0).cyl(0.08, 0.1, 0.06, '#3a3f44', 0.2, 1.53, 0, 8).build();
}
export function lampBulb() { return new PartBuilder().sphere(0.07, '#ffffff', 0.2, 1.48, 0, [1, 0.8, 1], 8).build(); }

// ---------- Kendaraan ----------
export function pickupTruck() {
  const b = new PartBuilder();
  b.box(0.62, 0.14, 1.3, C.dark, 0, 0.14, 0);
  b.box(0.64, 0.32, 0.55, '#2c8c8c', 0, 0.22, 0.34);
  b.box(0.58, 0.26, 0.4, '#2c8c8c', 0, 0.54, 0.24); b.box(0.56, 0.18, 0.02, C.glass, 0, 0.6, 0.45, [-0.2, 0, 0]);
  b.box(0.6, 0.04, 0.12, C.white, 0, 0.42, 0.63);
  b.box(0.64, 0.06, 0.66, '#24716f', 0, 0.28, -0.3);
  for (const x of [-0.31, 0.31]) b.box(0.03, 0.2, 0.66, '#24716f', x, 0.32, -0.3);
  b.box(0.64, 0.2, 0.03, '#24716f', 0, 0.32, -0.62);
  for (const [x, z] of [[-0.32, 0.38], [0.32, 0.38], [-0.32, -0.38], [0.32, -0.38]]) b.cyl(0.14, 0.14, 0.1, '#1c1c1c', x, 0.14, z, 10, [0, 0, Math.PI / 2]);
  b.box(0.1, 0.06, 0.02, '#fff1b0', -0.2, 0.36, 0.64); b.box(0.1, 0.06, 0.02, '#fff1b0', 0.2, 0.36, 0.64);
  return b.build();
}

export function tractor() {
  const b = new PartBuilder();
  b.box(0.42, 0.3, 0.75, '#e2793a', 0, 0.28, 0.15);
  b.box(0.36, 0.2, 0.32, '#d0662a', 0, 0.58, 0.32);
  b.cyl(0.035, 0.035, 0.35, C.dark, 0.12, 0.58, 0.42, 6);
  b.box(0.5, 0.05, 0.5, '#e2793a', 0, 1.02, -0.2);
  for (const [x, z] of [[-0.2, 0.1], [0.2, 0.1], [-0.2, -0.4], [0.2, -0.4]]) b.box(0.04, 0.55, 0.04, C.dark, x, 0.47, z);
  b.box(0.36, 0.05, 0.36, '#3a3f44', 0, 0.5, -0.18); // kursi
  for (const x of [-0.33, 0.33]) { b.cyl(0.3, 0.3, 0.2, '#1c1c1c', x, 0.3, -0.25, 12, [0, 0, Math.PI / 2]); b.cyl(0.15, 0.15, 0.21, '#e2793a', x, 0.3, -0.25, 8, [0, 0, Math.PI / 2]); }
  for (const x of [-0.25, 0.25]) b.cyl(0.15, 0.15, 0.12, '#1c1c1c', x, 0.15, 0.5, 10, [0, 0, Math.PI / 2]);
  b.box(0.8, 0.08, 0.25, C.steelDark, 0, 0.12, -0.75); // garu
  for (let i = 0; i < 5; i++) b.box(0.04, 0.12, 0.04, C.steel, -0.32 + i * 0.16, 0.02, -0.75);
  return b.build();
}

export function deliveryTruck() {
  const b = new PartBuilder();
  b.box(0.7, 0.14, 1.7, C.dark, 0, 0.16, 0);
  b.box(0.7, 0.5, 0.48, C.yellow, 0, 0.3, 0.58); b.box(0.64, 0.2, 0.02, C.glass, 0, 0.6, 0.83, [-0.15, 0, 0]);
  b.box(0.74, 0.75, 1.1, C.white, 0, 0.3, -0.25);
  b.box(0.75, 0.14, 1.11, '#4f9a3e', 0, 0.62, -0.25); // garis FIELDVERSE
  b.box(0.75, 0.05, 1.11, C.yellow, 0, 0.78, -0.25);
  for (const [x, z] of [[-0.35, 0.55], [0.35, 0.55], [-0.35, -0.55], [0.35, -0.55], [-0.35, -0.2], [0.35, -0.2]]) b.cyl(0.15, 0.15, 0.1, '#1c1c1c', x, 0.15, z, 10, [0, 0, Math.PI / 2]);
  return b.build();
}

// Sosok pengemudi sederhana yang terlihat di dalam kabin
export function driverFigure(color = '#1d5f55') {
  return new PartBuilder().box(0.2, 0.2, 0.14, color, 0, 0, 0).sphere(0.08, '#d9a47a', 0, 0.28, 0, [1, 1.05, 1], 8).build();
}

export function crateStack() {
  return new PartBuilder().box(0.3, 0.2, 0.3, C.woodLight, -0.1, 0, 0).box(0.3, 0.2, 0.3, '#c79a5c', 0.15, 0, 0.05).box(0.28, 0.18, 0.28, C.woodLight, 0.02, 0.2, 0.02).build();
}
