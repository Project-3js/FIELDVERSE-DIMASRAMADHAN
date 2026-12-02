import * as THREE from 'three';

// Efek visual ringan: ledakan partikel (pool) dan teks melayang.
export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.pool = []; this.active = []; this.texts = [];
    this.geo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
    for (let i = 0; i < 160; i++) {
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));
      m.visible = false; scene.add(m); this.pool.push(m);
    }
    this.enabled = true;
  }

  burst(pos, color = 0xf2b33d, count = 14, up = 2.5) {
    if (!this.enabled) return;
    for (let i = 0; i < count; i++) {
      const m = this.pool.pop(); if (!m) return;
      m.visible = true; m.position.set(pos.x + (Math.random() - 0.5) * 0.5, pos.y + 0.2, pos.z + (Math.random() - 0.5) * 0.5);
      m.material.color.set(color); m.material.opacity = 1; m.scale.setScalar(0.6 + Math.random() * 0.8);
      m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 2.2, up * (0.6 + Math.random() * 0.6), (Math.random() - 0.5) * 2.2);
      m.userData.life = 0.8 + Math.random() * 0.4; m.userData.age = 0;
      this.active.push(m);
    }
  }

  text(pos, str, color = '#ffffff') {
    if (!this.enabled) return;
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const x = c.getContext('2d');
    x.font = 'bold 30px "Trebuchet MS", "Segoe UI", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 6; x.strokeStyle = 'rgba(30,40,25,0.85)'; x.strokeText(str, 128, 32);
    x.fillStyle = color; x.fillText(str, 128, 32);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    s.scale.set(2.4, 0.6, 1); s.position.set(pos.x, pos.y + 1.2, pos.z); s.renderOrder = 999;
    s.userData.age = 0;
    this.scene.add(s); this.texts.push(s);
  }

  update(dt) {
    const s = dt / 1000;
    for (let i = this.active.length - 1; i >= 0; i--) {
      const m = this.active[i]; const u = m.userData;
      u.age += s; u.v.y -= 6 * s;
      m.position.addScaledVector(u.v, s); m.rotation.x += s * 5; m.rotation.y += s * 4;
      m.material.opacity = Math.max(0, 1 - u.age / u.life);
      if (u.age >= u.life) { m.visible = false; this.active.splice(i, 1); this.pool.push(m); }
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]; t.userData.age += s;
      t.position.y += s * 0.9; t.material.opacity = Math.max(0, 1 - t.userData.age / 1.6);
      if (t.userData.age > 1.6) { this.scene.remove(t); t.material.map.dispose(); t.material.dispose(); this.texts.splice(i, 1); }
    }
  }
}
