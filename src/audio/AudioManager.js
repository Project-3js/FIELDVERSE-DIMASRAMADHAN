// Audio prosedural original dengan Web Audio API (tanpa file eksternal).
// Musik: ambient pentatonik yang dibangkitkan; efek suara: sintesis oscillator/noise.
export class AudioManager {
  constructor() {
    this.ctx = null; this.musicVol = 0.4; this.sfxVol = 0.7; this.musicOn = true;
    this.nextNote = 0; this.step = 0; this.timer = null;
  }

  // Browser mewajibkan interaksi pengguna sebelum audio dimulai
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain(); this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain(); this.sfxGain.connect(this.master);
      this.setVolumes(this.musicVol, this.sfxVol);
      this.startMusic();
    } catch (e) { console.warn('Audio tidak tersedia:', e); this.ctx = null; }
  }

  setVolumes(music, sfx) {
    this.musicVol = music; this.sfxVol = sfx;
    if (!this.ctx) return;
    this.musicGain.gain.setTargetAtTime(music * 0.35, this.ctx.currentTime, 0.1);
    this.sfxGain.gain.setTargetAtTime(sfx * 0.6, this.ctx.currentTime, 0.05);
  }

  tone(freq, dur, { type = 'sine', vol = 0.3, attack = 0.005, slide = 0, delay = 0, out } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out || this.sfxGain); o.start(t); o.stop(t + dur + 0.05);
  }

  noise(dur, { vol = 0.2, filter = 800, delay = 0 } = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filter;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.sfxGain); src.start(t);
  }

  play(name) {
    if (!this.ctx || this.sfxVol <= 0) return;
    switch (name) {
      case 'click': this.tone(880, 0.06, { type: 'triangle', vol: 0.15 }); break;
      case 'plant': this.noise(0.12, { vol: 0.25, filter: 500 }); this.tone(330, 0.12, { type: 'sine', vol: 0.15, slide: 1.4 }); break;
      case 'harvest': [523, 659, 784].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', vol: 0.18, delay: i * 0.06 })); break;
      case 'build': this.noise(0.18, { vol: 0.35, filter: 300 }); this.tone(140, 0.2, { type: 'square', vol: 0.08, slide: 0.6 }); break;
      case 'produce': this.tone(440, 0.08, { type: 'square', vol: 0.05 }); this.tone(660, 0.1, { type: 'triangle', vol: 0.1, delay: 0.07 }); break;
      case 'coin': this.tone(988, 0.08, { type: 'square', vol: 0.07 }); this.tone(1319, 0.22, { type: 'square', vol: 0.07, delay: 0.07 }); break;
      case 'tick': this.tone(784, 0.09, { type: 'triangle', vol: 0.14 }); this.tone(1175, 0.16, { type: 'triangle', vol: 0.13, delay: 0.07 }); break;
      case 'error': this.tone(220, 0.15, { type: 'sawtooth', vol: 0.08, slide: 0.7 }); break;
      case 'level': [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.2, delay: i * 0.1 })); break;
      case 'remove': this.noise(0.25, { vol: 0.3, filter: 1200 }); break;
    }
  }

  // Musik ambient: penjadwal sederhana, akor berganti tiap 4 ketukan
  startMusic() {
    if (this.timer) return;
    const scale = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3];
    const chords = [[0, 2, 4], [3, 5, 7], [4, 6, 1], [1, 3, 5]];
    const beat = 0.55;
    this.nextNote = this.ctx.currentTime + 0.2;
    this.timer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      while (this.nextNote < this.ctx.currentTime + 0.6) {
        const chord = chords[Math.floor(this.step / 8) % chords.length];
        const delay = this.nextNote - this.ctx.currentTime;
        if (this.step % 8 === 0) chord.forEach((i) => this.tone(scale[i] / 2, beat * 7, { type: 'sine', vol: 0.12, attack: 0.4, delay, out: this.musicGain }));
        if (Math.random() < 0.55) {
          const n = scale[chord[Math.floor(Math.random() * 3)] + (Math.random() < 0.3 ? 1 : 0)] || scale[0];
          this.tone(n, beat * 1.6, { type: 'triangle', vol: 0.09, attack: 0.02, delay, out: this.musicGain });
        }
        if (this.step % 2 === 0) this.tone(scale[chord[0]] / 4, beat * 1.8, { type: 'sine', vol: 0.1, attack: 0.05, delay, out: this.musicGain });
        this.nextNote += beat; this.step++;
      }
    }, 150);
  }
}
