import * as THREE from 'three';

// Menggabungkan banyak primitif berwarna menjadi satu BufferGeometry (vertex color).
// Mengurangi jumlah draw call secara drastis untuk tanaman, bangunan, pekerja, dan truk.
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();

export class PartBuilder {
  constructor() { this.parts = []; }
  add(geo, color, pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1]) {
    this.parts.push({ geo, color, pos, rot, scale }); return this;
  }
  box(w, h, d, color, x = 0, y = 0, z = 0, rot) { return this.add(new THREE.BoxGeometry(w, h, d), color, [x, y + h / 2, z], rot); }
  cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 10, rot) { return this.add(new THREE.CylinderGeometry(rt, rb, h, seg), color, [x, y + h / 2, z], rot); }
  sphere(r, color, x = 0, y = 0, z = 0, scale = [1, 1, 1], seg = 8) { return this.add(new THREE.SphereGeometry(r, seg, Math.max(4, seg - 2)), color, [x, y, z], [0, 0, 0], scale); }
  cone(r, h, color, x = 0, y = 0, z = 0, seg = 8, rot) { return this.add(new THREE.ConeGeometry(r, h, seg), color, [x, y + h / 2, z], rot); }
  build() { return mergeParts(this.parts); }
}

export function mergeParts(parts) {
  let count = 0;
  const prepared = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    _e.set(p.rot[0], p.rot[1], p.rot[2]); _q.setFromEuler(_e);
    _m.compose(new THREE.Vector3(...p.pos), _q, new THREE.Vector3(...p.scale));
    g.applyMatrix4(_m);
    count += g.attributes.position.count;
    return { g, color: p.color };
  });
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
  let o = 0;
  for (const { g, color } of prepared) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    _c.set(color);
    for (let i = 0; i < n; i++) { col[(o + i) * 3] = _c.r; col[(o + i) * 3 + 1] = _c.g; col[(o + i) * 3 + 2] = _c.b; }
    o += n;
    g.dispose();
  }
  for (const p of parts) p.geo.dispose();
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

// Pseudo-random deterministik berdasarkan angka (untuk variasi model tanpa menyimpan data)
export function hashRand(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
