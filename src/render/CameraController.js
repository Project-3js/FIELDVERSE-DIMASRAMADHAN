import * as THREE from 'three';
import { GRID, WORLD_W } from '../core/constants.js';
import { clamp } from '../core/utils.js';

// Kamera isometrik ortografis: pan, zoom, dan rotasi 90°.
export class CameraController {
  constructor(canvas) {
    this.canvas = canvas;
    this.viewSize = 20;
    this.camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 300);
    this.target = new THREE.Vector3(0, 0, 0);
    this.goalTarget = this.target.clone();
    this.zoom = 1; this.goalZoom = 1.15;
    this.yawIndex = 0; this.yaw = Math.PI / 4; this.goalYaw = this.yaw;
    this.keys = new Set();
    this.follow = true; this.followFn = null; // kamera mengikuti Farm Manager
    // batas kamera mencakup pertanian (barat) dan Desa Fieldverse (timur)
    this.minX = -GRID / 2 - 4; this.maxX = WORLD_W - GRID / 2 + 4; this.minZ = -GRID / 2 - 4; this.maxZ = GRID / 2 + 6;
    this.update(0);
  }

  resize(w, h) {
    this.aspect = w / h;
    // Layar potret (ponsel): perluas area pandang agar lahan tetap terlihat utuh
    this.viewSize = this.aspect < 1 ? 14 / this.aspect : 20;
    const vs = this.viewSize;
    Object.assign(this.camera, { left: -vs * this.aspect / 2, right: vs * this.aspect / 2, top: vs / 2, bottom: -vs / 2 });
    this.camera.updateProjectionMatrix();
  }

  rotate(dir) { this.yawIndex = (this.yawIndex + dir + 4) % 4; this.goalYaw += dir * Math.PI / 2; }
  zoomBy(f) { this.goalZoom = clamp(this.goalZoom * f, 0.45, 3.2); this.onUser?.('zoom'); }
  setTarget(x, z) { this.goalTarget.set(clamp(x, this.minX, this.maxX), 0, clamp(z, this.minZ, this.maxZ)); }

  // Pan berdasarkan delta piksel layar
  panPixels(dx, dy) {
    const h = this.canvas.clientHeight || 1;
    const unitsPerPx = this.viewSize / this.zoom / h;
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    // faktor 1/sin(elevasi) agar pan vertikal terasa natural pada kamera miring
    const t = this.goalTarget.clone().addScaledVector(right, -dx * unitsPerPx).addScaledVector(fwd, dy * unitsPerPx * 1.45);
    this.follow = false; // menggeser manual melepas mode ikuti
    if (Math.abs(dx) + Math.abs(dy) > 2) this.onUser?.('pan');
    this.setTarget(t.x, t.z);
    this.target.copy(this.goalTarget);
  }

  update(dt) {
    const k = 1 - Math.pow(0.0001, dt / 1000 || 0);
    // Pan dengan keyboard
    const sp = 18 / this.zoom * dt / 1000;
    let mx = 0, mz = 0;
    if (this.keys.has('arrowup')) mz -= 1;
    if (this.keys.has('arrowdown')) mz += 1;
    if (this.keys.has('arrowleft')) mx -= 1;
    if (this.keys.has('arrowright')) mx += 1;
    if (mx || mz) { this.follow = false; this.onUser?.('pan'); }
    else if (this.follow && this.followFn) { const p = this.followFn(); if (p) this.setTarget(p.x, p.z); }
    if (mx || mz) {
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      const t = this.goalTarget.clone().addScaledVector(right, mx * sp).addScaledVector(fwd, -mz * sp);
      this.setTarget(t.x, t.z);
    }
    this.yaw += (this.goalYaw - this.yaw) * (dt ? k : 1);
    this.zoom += (this.goalZoom - this.zoom) * (dt ? k : 1);
    this.target.lerp(this.goalTarget, dt ? k : 1);
    const D = 50;
    this.camera.position.set(this.target.x + Math.sin(this.yaw) * D, D * 0.95, this.target.z + Math.cos(this.yaw) * D);
    this.camera.lookAt(this.target);
    this.camera.zoom = this.zoom;
    this.camera.updateProjectionMatrix();
  }
}
