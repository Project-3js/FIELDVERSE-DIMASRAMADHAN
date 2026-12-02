import { RESEARCH } from '../data/research.js';

export class ResearchSystem {
  constructor(game) { this.game = game; }
  has(id) { return this.game.state.researched.includes(id); }
  labs() { return Object.values(this.game.state.entities).filter((e) => e.type === 'research_lab').length; }

  check(id) {
    const r = RESEARCH[id]; const s = this.game.state;
    if (!r) return { ok: false, msg: 'Riset tidak dikenal' };
    if (this.has(id)) return { ok: false, msg: 'Sudah diriset' };
    if (s.currentResearch) return { ok: false, msg: 'Riset lain sedang berjalan' };
    if (this.labs() === 0) return { ok: false, msg: 'Bangun Kantor Riset terlebih dahulu' };
    if (s.level < r.level) return { ok: false, msg: `Butuh level ${r.level}` };
    const miss = r.req.filter((q) => !this.has(q));
    if (miss.length) return { ok: false, msg: 'Butuh: ' + miss.map((q) => RESEARCH[q].name).join(', ') };
    if (!this.game.economy.canAfford(r.cost)) return { ok: false, msg: 'Uang tidak cukup' };
    return { ok: true };
  }

  start(id) {
    const c = this.check(id); if (!c.ok) return c;
    this.game.economy.spend(RESEARCH[id].cost, 'research');
    this.game.state.currentResearch = { id, progress: 0, total: RESEARCH[id].time * 1000 };
    this.game.events.emit('researchStarted', { id });
    return { ok: true };
  }

  // Lebih banyak kantor riset = riset lebih cepat (+25% per kantor tambahan)
  update(dt) {
    const cr = this.game.state.currentResearch; if (!cr) return;
    const labs = this.labs(); if (!labs) return;
    cr.progress += dt * (1 + 0.25 * (labs - 1));
    if (cr.progress >= cr.total) {
      this.game.state.currentResearch = null;
      this.game.state.researched.push(cr.id);
      this.game.progression.addXp(Math.round(RESEARCH[cr.id].cost / 20));
      this.game.automation.dirty = true;
      this.game.events.emit('researchDone', { id: cr.id });
      this.game.events.emit('toast', { text: `Riset selesai: ${RESEARCH[cr.id].name}`, kind: 'good' });
    }
  }
}
