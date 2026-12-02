import { BUILDINGS, isProduction, isMachine, isStorage } from '../data/buildings.js';
import { clamp } from '../core/utils.js';

// Laporan efisiensi: skor 0–100 per aspek + saran.
export class EfficiencySystem {
  constructor(game) { this.game = game; this.cache = null; this.cd = 0; }

  report(force = false) {
    if (!force && this.cache && this.cd > 0) return this.cache;
    const g = this.game; const s = g.state; const ents = Object.values(s.entities);
    const fields = ents.filter((e) => e.type === 'field');
    const factories = ents.filter((e) => isProduction(e.type));
    const machines = ents.filter((e) => isMachine(e.type));
    const items = [];

    // 1. Produktivitas lahan
    const active = fields.filter((f) => f.crop).length;
    const prod = fields.length ? Math.round(active / fields.length * 100) : 0;
    items.push({ name: 'Produktivitas lahan', score: prod, detail: `${active}/${fields.length} lahan sedang ditanami.`, tip: prod < 70 ? 'Tanam lahan kosong, atur Tanaman Rencana agar pekerja/mesin menanam ulang otomatis.' : null });

    // 2. Waktu pengangkutan (rata-rata jalur lahan/pabrik → gudang)
    const sources = [...fields, ...factories].slice(0, 30);
    let sum = 0, n = 0, fail = 0;
    for (const e of sources) {
      const t = e.type === 'field' ? [e.x, e.z] : g.grid.approachTiles(e)[0];
      if (!t) { fail++; continue; }
      const p = g.grid.nearestStoragePath(t[0], t[1]);
      if (p) { sum += p.length; n++; } else fail++;
    }
    const avg = n ? sum / n : 0;
    const transport = sources.length ? clamp(Math.round(100 - Math.max(0, avg - 3) * 6 - fail * 15), 0, 100) : 100;
    items.push({ name: 'Waktu pengangkutan', score: transport, detail: n ? `Rata-rata ${avg.toFixed(1)} tile ke gudang${fail ? `, ${fail} lokasi tidak terjangkau` : ''}.` : 'Belum ada data.', tip: transport < 70 ? 'Bangun gudang lebih dekat dengan lahan/pabrik dan tambah jalan (pekerja 2x lebih cepat di jalan).' : null });

    // 3. Kapasitas gudang
    const cap = g.inventory.capacity(), used = g.inventory.used(); const ratio = cap ? used / cap : 1;
    const storage = Math.round(ratio < 0.75 ? 100 : ratio < 0.9 ? 75 : ratio < 1 ? 45 : 10);
    items.push({ name: 'Kapasitas gudang', score: storage, detail: `${used}/${cap} terpakai (${Math.round(ratio * 100)}%).`, tip: storage < 70 ? 'Jual barang berlebih, penuhi kontrak, atau bangun Gudang/Silo.' : null });

    // 4. Penggunaan mesin
    let mach = 100, mdetail = 'Belum ada mesin otomatis.';
    if (machines.length) {
      const ok = machines.filter((m) => m.status === 'working' || m.status === 'waiting').length;
      const avgDur = machines.reduce((a, m) => a + m.durability, 0) / machines.length;
      mach = Math.round(ok / machines.length * 80 + avgDur / 100 * 20);
      mdetail = `${ok}/${machines.length} mesin beroperasi, ketahanan rata-rata ${Math.round(avgDur)}%.`;
    }
    items.push({ name: 'Penggunaan mesin', score: mach, detail: mdetail, tip: mach < 70 ? 'Perbaiki mesin rusak dan pastikan bibit/angkutan tersedia.' : null });

    // 5. Pekerja menganggur
    let wscore = 100, wdetail = 'Belum ada pekerja.';
    if (s.workers.length) {
      const idle = s.workers.filter((w) => w.state === 'idle' || w.state === 'blocked').length;
      wscore = Math.round((1 - idle / s.workers.length) * 100);
      wdetail = `${idle}/${s.workers.length} pekerja sedang menganggur/terhambat.`;
    }
    items.push({ name: 'Pekerja aktif', score: wscore, detail: wdetail, tip: wscore < 60 ? 'Pindahkan pekerja menganggur ke tugas lain atau tambah lahan & pabrik.' : null });

    // 6. Biaya operasional
    const sum5 = g.economy.summary(5);
    const costScore = sum5.income + sum5.expense === 0 ? 100 : clamp(Math.round(100 - (sum5.expense / Math.max(1, sum5.income)) * 60), 0, 100);
    items.push({ name: 'Biaya operasional', score: costScore, detail: `5 menit terakhir: pendapatan F$ ${Math.round(sum5.income)}, biaya F$ ${Math.round(sum5.expense)}.`, tip: costScore < 60 ? 'Biaya lebih tinggi dari pendapatan. Jual produk olahan dan kurangi pekerja menganggur.' : null });

    // 7. Kelancaran produksi
    let pscore = 100, pdetail = 'Belum ada pabrik.';
    if (factories.length) {
      const run = factories.filter((f) => f.status === 'running').length;
      pscore = Math.round(run / factories.length * 100);
      const reasons = {};
      for (const f of factories) if (f.status !== 'running') reasons[f.status] = (reasons[f.status] || 0) + 1;
      pdetail = `${run}/${factories.length} pabrik berproduksi.`;
      items.push({ name: 'Kelancaran produksi', score: pscore, detail: pdetail, tip: pscore < 70 ? 'Lihat panel Masalah: pabrik biasanya berhenti karena bahan habis, tanpa operator, atau buffer penuh.' : null, reasons });
    } else items.push({ name: 'Kelancaran produksi', score: pscore, detail: pdetail, tip: null });

    const total = Math.round(items.reduce((a, i) => a + i.score, 0) / items.length);
    this.cache = { total, items }; this.cd = 2000;
    return this.cache;
  }

  update(dt) { this.cd -= dt; }
}
