import { ITEMS } from '../data/items.js';
import { CROPS } from '../data/crops.js';
import { CLIENTS } from '../data/names.js';

const MAX_OFFERS = 3;
const OFFER_LIFETIME = 8 * 60000;

// Kontrak pengiriman dengan target, tenggat, dan hadiah.
export class ContractSystem {
  constructor(game) { this.game = game; }
  get c() { return this.game.state.contracts; }
  maxActive() { return 2 + (this.game.state.level >= 6 ? 1 : 0); }

  generate() {
    const g = this.game; const lvl = g.state.level; const rng = g.rng;
    const pool = Object.keys(ITEMS).filter((id) => ITEMS[id].category !== 'supply' && g.isItemAvailable(id));
    if (!pool.length) return null;
    const item = rng.pick(pool);
    const isCrop = ITEMS[item].category === 'crop';
    const challenge = lvl >= 6 && rng() < 0.25;
    let qty = isCrop ? rng.int(8, 16) + lvl * 2 : rng.int(2, 4) + Math.floor(lvl / 2);
    if (challenge) qty = Math.round(qty * 2);
    const repMult = 1 + Math.min(0.3, this.c.reputation * 0.02);
    const reward = Math.round(qty * ITEMS[item].price * (1.25 + rng() * 0.25) * repMult * (challenge ? 1.3 : 1));
    const grow = isCrop ? CROPS[item].growMin : 15;
    const duration = Math.round((grow * 2 + 8 + rng.int(0, 6)) * 60000 * (challenge ? 1.5 : 1));
    return {
      id: this.c.nextId++, client: rng.pick(CLIENTS), item, qty, reward, xp: Math.round(reward / 8),
      duration, offeredAt: g.state.simTime, challenge,
    };
  }

  update(dt) {
    const c = this.c; const now = this.game.state.simTime;
    c.offers = c.offers.filter((o) => now - o.offeredAt < OFFER_LIFETIME);
    c.nextOffer -= dt;
    if (c.nextOffer <= 0) {
      c.nextOffer = 45000;
      if (c.offers.length < MAX_OFFERS) { const o = this.generate(); if (o) { c.offers.push(o); this.game.events.emit('contractOffer', o); } }
    }
    for (const a of [...c.active]) {
      if (now >= a.deadline) this.fail(a);
    }
  }

  accept(id) {
    const c = this.c; const o = c.offers.find((x) => x.id === id);
    if (!o) return { ok: false, msg: 'Penawaran sudah tidak tersedia' };
    if (c.active.length >= this.maxActive()) return { ok: false, msg: `Maksimal ${this.maxActive()} kontrak aktif` };
    c.offers = c.offers.filter((x) => x.id !== id);
    c.active.push({ ...o, delivered: 0, deadline: this.game.state.simTime + o.duration });
    this.game.events.emit('contractAccepted', o);
    return { ok: true };
  }

  deliver(id) {
    const a = this.c.active.find((x) => x.id === id); if (!a) return { ok: false, msg: 'Kontrak tidak ditemukan' };
    const have = this.game.inventory.count(a.item);
    const n = Math.min(have, a.qty - a.delivered);
    if (n <= 0) return { ok: false, msg: `Tidak ada ${ITEMS[a.item].name} di gudang` };
    this.game.inventory.remove(a.item, n);
    a.delivered += n;
    if (a.delivered >= a.qty) this.complete(a);
    return { ok: true, n, done: a.delivered >= a.qty };
  }

  complete(a) {
    const g = this.game;
    this.c.active = this.c.active.filter((x) => x.id !== a.id);
    g.economy.earn(a.reward, 'contracts');
    g.progression.addXp(a.xp);
    g.state.stats.contracts++;
    if (a.challenge) g.state.stats.challengeDone = (g.state.stats.challengeDone || 0) + 1;
    this.c.reputation = Math.min(15, this.c.reputation + 1);
    g.events.emit('contractDone', a);
    g.events.emit('toast', { text: `Kontrak selesai! +F$ ${a.reward.toLocaleString('id-ID')} dari ${a.client}`, kind: 'good' });
  }

  fail(a) {
    const g = this.game;
    this.c.active = this.c.active.filter((x) => x.id !== a.id);
    // Penalti 10% hadiah (tidak membuat saldo negatif). Barang yang sudah dikirim dibayar 50% harga pasar.
    const partial = Math.round(a.delivered * ITEMS[a.item].price * 0.5);
    if (partial) g.economy.earn(partial, 'contracts');
    const pen = Math.min(g.state.money, Math.round(a.reward * 0.1));
    g.economy.spend(pen, 'penalty');
    this.c.reputation = Math.max(0, this.c.reputation - 2);
    g.state.stats.contractsFailed++;
    g.events.emit('toast', { text: `Kontrak ${a.client} gagal. Penalti F$ ${pen}`, kind: 'bad' });
    g.events.emit('contractFailed', a);
  }

  abandon(id) {
    const a = this.c.active.find((x) => x.id === id); if (!a) return { ok: false, msg: 'Kontrak tidak ditemukan' };
    this.fail(a); return { ok: true };
  }
}
