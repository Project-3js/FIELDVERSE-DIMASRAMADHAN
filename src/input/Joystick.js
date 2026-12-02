// Joystick virtual untuk layar sentuh (Android & iOS).
// Memakai Pointer Events dengan pointer capture sehingga jari di joystick tidak
// bertabrakan dengan jari lain yang menggeser/zoom kamera di kanvas.
export class Joystick {
  constructor(el, { radius = 52, deadzone = 0.12, sensitivity = 1 } = {}) {
    this.el = el; this.base = el.querySelector('.joy-base'); this.knob = el.querySelector('.joy-knob');
    this.radius = radius; this.deadzone = deadzone; this.sensitivity = sensitivity;
    this.vec = { x: 0, y: 0, mag: 0, run: false };
    this.pointerId = null; this.center = { x: 0, y: 0 };
    this.onDown = this.onDown.bind(this); this.onMove = this.onMove.bind(this); this.onUp = this.onUp.bind(this);
    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('lostpointercapture', this.onUp);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get active() { return this.pointerId !== null; }

  onDown(e) {
    if (this.pointerId !== null) return;
    e.preventDefault(); e.stopPropagation();
    this.pointerId = e.pointerId;
    try { this.el.setPointerCapture(e.pointerId); } catch { /* beberapa browser lama */ }
    const r = this.base.getBoundingClientRect();
    this.center = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    this.radius = r.width / 2 * 0.78;
    this.el.classList.add('active');
    this.onMove(e);
    this.onStart?.();
  }

  onMove(e) {
    if (e.pointerId !== this.pointerId) return;
    e.preventDefault();
    let dx = e.clientX - this.center.x, dy = e.clientY - this.center.y;
    const d = Math.hypot(dx, dy);
    if (d > this.radius) { dx = dx / d * this.radius; dy = dy / d * this.radius; }
    this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    let mag = Math.min(1, d / this.radius);
    if (mag < this.deadzone) { this.vec = { x: 0, y: 0, mag: 0, run: false }; return; }
    // Sensitivitas: >1 = dorongan kecil sudah cepat; <1 = perlu dorongan lebih jauh
    mag = Math.min(1, ((mag - this.deadzone) / (1 - this.deadzone)) * this.sensitivity);
    const ux = dx / (d || 1), uy = dy / (d || 1);
    this.vec = { x: ux * mag, y: uy * mag, mag, run: mag > 0.93 };
  }

  onUp(e) {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.vec = { x: 0, y: 0, mag: 0, run: false };
    this.knob.style.transform = 'translate(-50%, -50%)';
    this.el.classList.remove('active');
  }

  reset() { if (this.pointerId !== null) this.onUp({ pointerId: this.pointerId }); }
}
