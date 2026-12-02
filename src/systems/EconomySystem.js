import { upkeepOf } from '../data/buildings.js';
const VEHICLE_UPKEEP = { pickup: 1, tractor: 1.5, delivery: 2 };
// Saldo, transaksi, dan buku besar (ledger) untuk laporan pendapatan/biaya.
export class EconomySystem {
  constructor(game) { this.game = game; this._wageAcc = 0; this.unpaid = false; }

  // Biaya perawatan bangunan, mesin, dan kendaraan per menit (waktu game)
  upkeepPerMin() {
    let n = 0;
    for (const e of Object.values(this.game.state.entities)) n += upkeepOf(e);
    for (const v of this.game.state.vehicles || []) n += VEHICLE_UPKEEP[v.type] || 0;
    return n;
  }
  updateUpkeep(dt) {
    const cost = this.upkeepPerMin() * dt / 60000;
    if (cost <= 0) { this.unpaid = false; return; }
    // Tidak pernah membuat saldo negatif: bila tak terbayar, pabrik & mesin berhenti sementara
    this.unpaid = !this.drain(cost, 'maintenance');
  }
  get money() { return this.game.state.money; }
  canAfford(n) { return Number.isFinite(n) && n >= 0 && this.game.state.money >= n; }

  spend(n, kind = 'other') {
    if (!Number.isFinite(n) || n < 0) return false;
    if (n === 0) return true;
    if (this.game.state.money < n) return false;
    this.game.state.money -= n;
    this.game.state.stats.spent += n;
    this.log(-n, kind);
    this.game.events.emit('money', { delta: -n, kind });
    return true;
  }

  earn(n, kind = 'other') {
    if (!Number.isFinite(n) || n <= 0) return;
    this.game.state.money += n;
    this.game.state.stats.earned += n;
    this.log(n, kind);
    this.game.events.emit('money', { delta: n, kind });
  }

  // Biaya kontinu (gaji). Mengembalikan false bila saldo tidak cukup.
  drain(n, kind) {
    if (n <= 0) return true;
    if (this.game.state.money < n) return false;
    this.game.state.money -= n;
    this.game.state.stats.spent += n;
    this._acc = this._acc || {};
    this._acc[kind] = (this._acc[kind] || 0) + n;
    if (this._acc[kind] >= 1) { this.log(-this._acc[kind], kind); this._acc[kind] = 0; }
    return true;
  }

  log(amount, kind) {
    const L = this.game.state.ledger;
    L.push({ t: this.game.state.simTime, a: Math.round(amount * 100) / 100, k: kind });
    const cutoff = this.game.state.simTime - 10 * 60000;
    while (L.length && L[0].t < cutoff) L.shift();
    if (L.length > 2000) L.splice(0, L.length - 2000);
  }

  // Ringkasan pendapatan & biaya dalam N menit terakhir (waktu game)
  // operational=true: abaikan pengeluaran investasi sekali bayar (bangunan, riset, ekspansi, rekrut)
  summary(minutes = 5, operational = false) {
    const cutoff = this.game.state.simTime - minutes * 60000;
    const capex = new Set(['construction', 'research', 'expansion', 'workers', 'refund', 'vehicles']);
    let income = 0, expense = 0; const byKind = {};
    for (const e of this.game.state.ledger) {
      if (e.t < cutoff) continue;
      if (operational && capex.has(e.k)) continue;
      if (e.a > 0) income += e.a; else expense -= e.a;
      byKind[e.k] = (byKind[e.k] || 0) + e.a;
    }
    const span = Math.max(1, Math.min(minutes, this.game.state.simTime / 60000));
    return { income, expense, net: income - expense, perMin: (income - expense) / span, byKind };
  }
}
