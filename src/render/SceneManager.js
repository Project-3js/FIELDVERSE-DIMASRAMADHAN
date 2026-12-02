import * as THREE from 'three';
import { CameraController } from './CameraController.js';

// [jam, langit, warna matahari, intensitas matahari, intensitas ambien, warna ambien, tingkat malam]
const DAY_KEYS = [
  [4.5, '#2a3355', '#7f8fbf', 0.22, 0.45, '#8a9ac8', 1],
  [5.6, '#e9b99a', '#ffb07a', 0.55, 0.7, '#f3d2b8', 0.55],
  [7, '#cfe6ee', '#ffe2b8', 1.3, 1.02, '#fdf1dc', 0],
  [12, '#bfe3ef', '#fff1d6', 1.65, 1.15, '#fdf6e3', 0],
  [16.5, '#cde2e8', '#ffe6c0', 1.45, 1.08, '#fdf0da', 0],
  [18.4, '#f0b98a', '#ff9a5a', 0.85, 0.85, '#f6caa4', 0.25],
  [19.4, '#46568a', '#8a96c8', 0.32, 0.55, '#8f9ccc', 0.85],
  [21, '#1f2848', '#6a7ab0', 0.22, 0.45, '#7f8fc0', 1],
];

// Renderer, scene, pencahayaan, dan kamera.
export class SceneManager {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#bfe3ef');
    this.scene.fog = new THREE.Fog('#bfe3ef', 60, 120);

    const hemi = new THREE.HemisphereLight('#fdf6e3', '#6a8a4a', 1.15);
    this.scene.add(hemi); this.hemi = hemi;
    this.sunOffset = new THREE.Vector3(-18, 30, 14);
    this.sun = new THREE.DirectionalLight('#fff1d6', 1.65);
    this.sun.position.set(-18, 30, 14);
    this.sun.shadow.camera.left = -28; this.sun.shadow.camera.right = 28;
    this.sun.shadow.camera.top = 28; this.sun.shadow.camera.bottom = -28;
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 90;
    this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sun); this.scene.add(this.sun.target);

    this.cameraCtl = new CameraController(canvas);
    this.camera = this.cameraCtl.camera;
    this.applySettings(settings);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  applySettings(s) {
    const q = s.quality || 'high';
    const shadows = s.shadows ?? 'high';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'low' ? 1 : q === 'medium' ? 1.5 : 2));
    this.renderer.shadowMap.enabled = shadows !== 'off';
    this.sun.castShadow = shadows !== 'off';
    const size = shadows === 'low' ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) { this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; }
    this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }

  resize() {
    const w = this.canvas.clientWidth || window.innerWidth, h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.cameraCtl.resize(w, h);
  }

  // Siklus siang-malam: warna langit, matahari/bulan, dan cahaya ambien mengikuti jam (0–24).
  // Mengembalikan tingkat malam 0..1 (dipakai untuk menyalakan lampu & jendela).
  setDaylight(hour) {
    const K = DAY_KEYS; let a = K[K.length - 1], b = K[0];
    for (let i = 0; i < K.length; i++) { if (K[i][0] > hour) { b = K[i]; a = K[(i - 1 + K.length) % K.length]; break; } if (i === K.length - 1) { a = K[i]; b = K[0]; } }
    const span = ((b[0] - a[0]) + 24) % 24 || 24; const t = (((hour - a[0]) + 24) % 24) / span;
    const c1 = this._c1 || (this._c1 = new THREE.Color()); const c2 = this._c2 || (this._c2 = new THREE.Color());
    c1.set(a[1]).lerp(c2.set(b[1]), t); this.scene.background.copy(c1); this.scene.fog.color.copy(c1);
    this.sun.color.set(a[2]).lerp(c2.set(b[2]), t);
    this.sun.intensity = a[3] + (b[3] - a[3]) * t;
    this.hemi.intensity = a[4] + (b[4] - a[4]) * t;
    this.hemi.color.set(a[5]).lerp(c2.set(b[5]), t);
    const night = a[6] + (b[6] - a[6]) * t;
    // Matahari bergerak timur → barat (06–18). Malam: cahaya bulan dari arah berlawanan.
    const day = hour >= 6 && hour < 18.5;
    const ang = day ? ((hour - 6) / 12.5) * Math.PI : 0.6 * Math.PI;
    this.sunOffset.set(Math.cos(ang) * 26, 10 + Math.sin(ang) * 24, 12 + (day ? 0 : 6));
    this.nightLevel = night;
    return night;
  }

  render() {
    // Bayangan mengikuti titik fokus kamera agar tetap tajam
    const t = this.cameraCtl.target;
    this.sun.position.set(t.x + this.sunOffset.x, this.sunOffset.y, t.z + this.sunOffset.z); this.sun.target.position.copy(t);
    this.renderer.render(this.scene, this.camera);
  }
}
