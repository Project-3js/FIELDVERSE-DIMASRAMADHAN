import { GOALS, STAGES } from '../data/goals.js';
import { LEVEL_BONUS_PER_LEVEL } from '../core/constants.js';

export const xpForLevel = (l) => Math.round(150 * Math.pow(l, 1.6));
export const MAX_LEVEL = 30;

export class ProgressionSystem {
  constructor(game) { this.game = game; this.goalCd = 0; this.stageIndex = 0; }

  addXp(n) {
    const s = this.game.state;
    if (!Number.isFinite(n) || n <= 0) return;
    s.xp += n;
    while (s.level < MAX_LEVEL && s.xp >= xpForLevel(s.level)) {
      s.xp -= xpForLevel(s.level);
      s.level++;
      const bonus = LEVEL_BONUS_PER_LEVEL * s.level;
      this.game.economy.earn(bonus, 'bonus');
      this.game.events.emit('levelUp', { level: s.level, bonus });
    }
  }

  // Langkah panduan misi aktif (dibaca dari kondisi game saat ini)
  guide(goal = this.currentGoal()) {
    if (!goal?.guide) return [];
    try { return goal.guide(this.game).filter(Boolean); } catch (e) { console.error('[Misi]', goal.id, e); return []; }
  }
  nextStep(goal) { return this.guide(goal).find((s) => !s.done && !s.tip) || null; }

  // Save lama: misi yang kondisinya sudah terpenuhi dilewati tanpa hadiah ganda
  syncGoalsSilently() {
    let i = 0;
    while (i < GOALS.length) { let done = false; try { const [v, t] = GOALS[i].check(this.game); done = v >= t; } catch { done = false; } if (!done) break; i++; }
    this.game.state.goalIndex = i;
  }

  currentGoal() { return GOALS[this.game.state.goalIndex] || null; }
  goalProgress() { const g = this.currentGoal(); if (!g) return null; const [v, t] = g.check(this.game); return { goal: g, value: Math.min(v, t), target: t, done: v >= t }; }

  computeStage() {
    let i = 0;
    for (let k = 1; k < STAGES.length; k++) { if (STAGES[k].check(this.game)) i = k; else break; }
    return i;
  }

  update(dt) {
    this.goalCd -= dt;
    if (this.goalCd > 0) return;
    this.goalCd = 1000;
    // Misi lanjutan dimulai setelah tutorial selesai/dilewati (tidak berjalan bersamaan)
    const p = this.game.tutorial?.active ? null : this.goalProgress();
    if (p && p.done) {
      const s = this.game.state;
      s.goalIndex++;
      this.game.economy.earn(p.goal.reward, 'bonus');
      this.addXp(p.goal.xp);
      this.game.events.emit('goalComplete', p.goal);
    }
    const st = this.computeStage();
    if (st > this.stageIndex) { if (this.stageReady) this.game.events.emit('stageUp', { index: st, name: STAGES[st].name }); }
    this.stageIndex = st; this.stageReady = true;
  }
}
