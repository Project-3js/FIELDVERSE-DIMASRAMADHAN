import { ITEMS } from '../data/items.js';
import { CROPS } from '../data/crops.js';
import { clamp } from '../core/utils.js';
import { REMOTE_SELL_FACTOR, DELIVERY_SELL_FACTOR, STALL_SPECIAL_BONUS, MARKET_PEAK_BONUS } from '../core/constants.js';
import { MARKET_HOURS } from '../data/town.js';
import { phaseOf, inHours } from '../core/clock.js';
import { cargoTake } from './cargo.js';

// Pasar: harga dinamis berdasarkan permintaan + tren barang.
export class MarketSystem {
  constructor(game) { this.game = game; }
  get m() { return this.game.state.market; }

  demand(id) { return this.m.demand[id] ?? 1; }
  price(id) {
    const base = ITEMS[id]?.price || 0;
    const trend = this.m.trend && this.m.trend.item === id ? this.m.trend.mult : 1;
    return Math.max(1, Math.round(base * this.demand(id) * trend * this.game.mods().sellMult));
  }
  demandLabel(id) {
    const d = this.demand(id) * (this.m.trend?.item === id ? this.m.trend.mult : 1);
    if (d >= 1.15) return 'Tinggi'; if (d <= 0.85) return 'Rendah'; return 'Normal';
  }
  // Ketersediaan stok di pasar (kebalikan dari permintaan): makin banyak dijual, makin melimpah
  supplyLabel(id) {
    const d = this.demand(id);
    if (d <= 0.85) return 'Melimpah'; if (d >= 1.12) return 'Langka'; return 'Cukup';
  }
  category(id) {
    if (ITEMS[id]?.category === 'product') return 'Olahan';
    if (id === 'strawberry') return 'Buah';
    if (id === 'rice' || id === 'wheat') return 'Biji-bijian';
    return 'Sayuran';
  }
  // Perubahan harga dibanding catatan sebelumnya: 1 naik, -1 turun, 0 tetap
  trendDir(id) {
    const h = this.m.history?.[id]; if (!h || h.length < 2) return 0;
    const a = h[h.length - 2], b = h[h.length - 1];
    return b > a * 1.02 ? 1 : b < a * 0.98 ? -1 : 0;
  }
  remotePrice(id) { return Math.max(1, Math.round(this.price(id) * REMOTE_SELL_FACTOR)); }

  // Pasar ramai di siang hari: harga kios +5%
  isPeak() { return phaseOf(this.game.clock().hour) === 'siang'; }
  stallOpen(stall) { return stall.hall || inHours(this.game.clock().hour, MARKET_HOURS); }
  stallAccepts(stall, id) { return ITEMS[id] && ITEMS[id].category !== 'supply' && (stall.items === '*' || stall.items.includes(id)); }
  stallFactor(stall, id) {
    return 1 + (stall.items !== '*' && stall.items.includes(id) ? STALL_SPECIAL_BONUS : 0) + (this.isPeak() ? MARKET_PEAK_BONUS : 0);
  }
  stallPrice(stall, id) { return Math.max(1, Math.round(this.price(id) * this.stallFactor(stall, id))); }

  // Inti penjualan: harga per unit dihitung ulang karena permintaan turun sedikit per unit
  _sellUnits(id, qty, factor) {
    let total = 0;
    for (let i = 0; i < qty; i++) {
      total += Math.max(1, Math.round(this.price(id) * factor));
      this.m.demand[id] = clamp(this.demand(id) - 0.0025, 0.7, 1.5);
    }
    return total;
  }
  _record(id, qty, total, kind) {
    this.game.economy.earn(total, kind);
    this.game.state.stats.sold += qty;
    this.game.progression.addXp(Math.max(1, Math.round(total / 40)));
    this.game.events.emit('sold', { id, qty, total, kind });
  }

  // Jual jarak jauh dari gudang lewat pengepul (85% harga pasar)
  sell(id, qty) {
    const item = ITEMS[id];
    if (!item || item.category === 'supply') return { ok: false, msg: 'Barang ini tidak bisa dijual' };
    qty = Math.floor(Math.min(qty, this.game.inventory.count(id)));
    if (qty <= 0) return { ok: false, msg: 'Stok tidak ada' };
    if (!this.game.inventory.remove(id, qty)) return { ok: false, msg: 'Stok tidak cukup' };
    const total = this._sellUnits(id, qty, REMOTE_SELL_FACTOR);
    this._record(id, qty, total, 'sales');
    return { ok: true, total, qty };
  }
  // Perkiraan total penjualan (untuk tampilan UI)
  previewTotal(id, qty, factor) { const d = this.demand(id); let t = 0, dd = d; for (let i = 0; i < qty; i++) { t += Math.max(1, Math.round(this.price(id) * factor * dd / d)); dd = clamp(dd - 0.0025, 0.7, 1.5); } return t; }

  // Jual di kios Pasar Desa dari wadah fisik (tas Manajer / bak kendaraan)
  sellAtStall(stall, id, qty, containers) {
    if (!stall) return { ok: false, msg: 'Kios tidak ditemukan' };
    if (!this.stallOpen(stall)) return { ok: false, msg: `${stall.name} tutup (buka ${MARKET_HOURS[0]}:00–${MARKET_HOURS[1]}:00). Grosir di gedung pasar buka 24 jam.` };
    if (!this.stallAccepts(stall, id)) return { ok: false, msg: `${stall.name} tidak membeli ${ITEMS[id]?.name || 'barang ini'}` };
    const have = containers.reduce((a, c) => a + (c[id] || 0), 0);
    qty = Math.floor(Math.min(qty, have));
    if (!Number.isFinite(qty) || qty <= 0) return { ok: false, msg: `Kamu tidak membawa ${ITEMS[id].name}. Muat dulu dari gudang.` };
    let left = qty;
    for (const c of containers) left -= cargoTake(c, id, left);
    const total = this._sellUnits(id, qty, this.stallFactor(stall, id));
    this._record(id, qty, total, 'market');
    this.game.state.stats.stallSales = (this.game.state.stats.stallSales || 0) + qty;
    return { ok: true, total, qty };
  }

  // Penjualan oleh Truk Antar di dermaga pasar (95%)
  sellCargo(cargo) {
    let total = 0, units = 0;
    for (const id of Object.keys(cargo)) {
      const qty = cargo[id]; if (!qty || ITEMS[id]?.category === 'supply') continue;
      const t = this._sellUnits(id, qty, DELIVERY_SELL_FACTOR);
      delete cargo[id];
      this._record(id, qty, t, 'delivery');
      total += t; units += qty;
    }
    return { total, units };
  }

  // Rekomendasi: tanaman dengan untung per menit tertinggi & produk termahal relatif bahan
  bestCrops() {
    return Object.keys(CROPS).filter((id) => this.game.crops.isUnlocked(id)).map((id) => {
      const c = CROPS[id];
      const profit = (c.yield * this.game.mods().yieldMult * (c.needsFertilizer ? 0.6 : 1) * this.price(id) - c.seedPrice) / c.growMin;
      return { id, profit };
    }).sort((a, b) => b.profit - a.profit);
  }

  seedCost(cropId, qty) { return Math.round(CROPS[cropId].seedPrice * qty * (qty >= 20 ? 0.85 : 1)); }
  buySeeds(cropId, qty) {
    if (!this.game.crops.isUnlocked(cropId)) return { ok: false, msg: 'Tanaman belum dibuka' };
    const cost = this.seedCost(cropId, qty);
    if (!this.game.economy.spend(cost, 'seeds')) return { ok: false, msg: 'Uang tidak cukup' };
    this.game.state.seeds[cropId] = (this.game.state.seeds[cropId] || 0) + qty;
    this.game.events.emit('bought', { id: cropId, qty });
    return { ok: true, cost };
  }
  buyFertilizer(qty) {
    const cost = ITEMS.fertilizer.buyPrice * qty;
    if (!this.game.economy.spend(cost, 'supplies')) return { ok: false, msg: 'Uang tidak cukup' };
    this.game.inventory.add('fertilizer', qty);
    return { ok: true, cost };
  }

  // Catatan harga untuk panah tren (maks. 12 catatan per barang)
  recordHistory() {
    const m = this.m; if (!m.history) m.history = {};
    for (const id of Object.keys(ITEMS)) {
      if (ITEMS[id].category === 'supply') continue;
      const h = m.history[id] || (m.history[id] = []);
      h.push(this.price(id)); if (h.length > 12) h.shift();
    }
  }

  update(dt) {
    const m = this.m;
    if (!m.history) this.recordHistory();
    // Permintaan pulih perlahan menuju 1
    const k = dt / 1000 * 0.004;
    for (const id of Object.keys(m.demand)) m.demand[id] += (1 - m.demand[id]) * Math.min(1, k);
    m.nextDrift -= dt; m.nextTrend -= dt;
    if (m.nextDrift <= 0) {
      m.nextDrift = 120000;
      for (const id of Object.keys(m.demand)) m.demand[id] = clamp(m.demand[id] + (this.game.rng() - 0.5) * 0.16, 0.7, 1.35);
      this.recordHistory();
      this.game.events.emit('marketChanged');
    }
    if (m.nextTrend <= 0) {
      m.nextTrend = 300000;
      const pool = Object.keys(ITEMS).filter((id) => ITEMS[id].category !== 'supply' && this.game.isItemAvailable(id));
      if (pool.length) {
        const item = this.game.rng.pick(pool);
        m.trend = { item, mult: 1.3, until: this.game.state.simTime + 180000 };
        this.game.events.emit('toast', { text: `Tren pasar: ${ITEMS[item].name} sedang dicari (+30%)`, kind: 'info' });
      }
    }
    if (m.trend && this.game.state.simTime > m.trend.until) m.trend = null;
  }
}
