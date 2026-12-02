import { BUILDINGS, isProduction, isMachine } from '../data/buildings.js';
import { ITEMS } from '../data/items.js';
import { CROPS } from '../data/crops.js';

// Mendeteksi masalah operasional dan menyarankan solusi.
export class ProblemSystem {
  constructor(game) { this.game = game; this.list = []; this.cd = 0; this.byEntity = new Map(); }

  update(dt) {
    this.cd -= dt; if (this.cd > 0) return; this.cd = 1000;
    const g = this.game; const s = g.state; const out = []; this.byEntity.clear();
    const add = (p) => { out.push(p); if (p.entityId) this.byEntity.set(p.entityId, p); };
    const cap = g.inventory.capacity(), used = g.inventory.used();
    if (cap > 0 && used >= cap) add({ sev: 3, title: 'Gudang penuh', reason: `Terpakai ${used}/${cap}. Panen, angkutan, dan pabrik tertahan.`, fix: 'Jual barang di Pasar, kirim kontrak, atau bangun Gudang/Silo baru.' });
    else if (cap > 0 && used / cap > 0.9) add({ sev: 2, title: 'Gudang hampir penuh', reason: `Terpakai ${used}/${cap}.`, fix: 'Jual sebagian barang atau tambah kapasitas.' });
    if (g.economy.unpaid) add({ sev: 3, title: 'Biaya perawatan tidak terbayar', reason: `Perawatan F$ ${g.economy.upkeepPerMin().toFixed(1)}/mnt melebihi saldo. Pabrik & mesin berhenti.`, fix: 'Jual hasil panen, atau matikan mesin/pabrik/sprinkler yang tidak perlu.' });
    if (g.workers.onStrike) add({ sev: 3, title: 'Pekerja mogok', reason: 'Saldo tidak cukup untuk membayar gaji.', fix: 'Jual barang untuk mendapatkan uang, atau kurangi pekerja.' });
    for (const e of Object.values(s.entities)) {
      const name = BUILDINGS[e.type].name;
      if (isProduction(e.type)) {
        const r = BUILDINGS[e.type].recipe;
        if (e.status === 'no_input') add({ sev: 2, entityId: e.id, title: `${name}: bahan baku habis`, reason: `Butuh ${Object.entries(r.in).map(([id, n]) => `${n} ${ITEMS[id].name}`).join(' + ')}.`, fix: `Tanam/panen ${(e.missing || Object.keys(r.in)).map((id) => ITEMS[id].name).join(', ')} atau tunggu produksi pemasok.` });
        else if (e.status === 'output_full') add({ sev: 2, entityId: e.id, title: `${name}: buffer hasil penuh`, reason: 'Produksi berhenti karena hasil tidak diangkut.', fix: 'Tugaskan pekerja Angkut, bangun Garasi Truk, atau sambungkan Konveyor ke gudang.' });
        else if (e.status === 'not_connected') add({ sev: 2, entityId: e.id, title: `${name}: tidak terhubung`, reason: 'Tidak ada jalan yang menghubungkan pabrik ke gudang.', fix: 'Bangun Jalan dari sisi pabrik ke sisi gudang.' });
        else if (e.status === 'no_operator') add({ sev: 2, entityId: e.id, title: `${name}: tanpa operator`, reason: 'Pabrik butuh pekerja untuk beroperasi.', fix: 'Ubah tugas satu pekerja menjadi Operator, atau riset Produksi Otomatis.' });
        else if (e.status === 'no_money') add({ sev: 2, entityId: e.id, title: `${name}: biaya produksi`, reason: 'Saldo tidak cukup untuk biaya produksi.', fix: 'Jual barang untuk menambah saldo.' });
      } else if (isMachine(e.type)) {
        if (e.status === 'broken') add({ sev: 3, entityId: e.id, title: `${name}: rusak`, reason: 'Ketahanan mesin habis sehingga mesin berhenti.', fix: `Pilih mesin lalu tekan Perbaiki (F$ ${g.automation.repairCost(e)}).` });
        else if (e.status === 'no_seed') add({ sev: 2, entityId: e.id, title: `${name}: bibit habis`, reason: e.msg || 'Tidak ada bibit untuk ditanam.', fix: 'Beli bibit di Pasar atau aktifkan beli bibit otomatis.' });
        else if (e.status === 'buffer_full') add({ sev: 2, entityId: e.id, title: `${name}: buffer penuh`, reason: 'Hasil panen menumpuk di mesin.', fix: 'Tugaskan pekerja Angkut, Garasi Truk, atau sambungkan Konveyor ke gudang.' });
        else if (e.status === 'no_fields') add({ sev: 1, entityId: e.id, title: `${name}: tidak ada lahan`, reason: `Tidak ada lahan dalam radius ${BUILDINGS[e.type].radius}.`, fix: 'Pindahkan mesin ke tengah kelompok lahan.' });
      } else if (e.type === 'sprinkler' && e.enabled !== false && !e.powered) {
        add({ sev: 1, entityId: e.id, title: 'Sprinkler tanpa air', reason: 'Tidak ada Menara Air dalam radius 7.', fix: 'Bangun Menara Air di dekat sprinkler.' });
      } else if (e.type === 'field' && e.crop && CROPS[e.crop].needsWater && !e.irrigated) {
        add({ sev: 1, entityId: e.id, title: 'Padi tanpa irigasi', reason: 'Padi tumbuh 50% lebih lambat tanpa air.', fix: 'Pasang Sprinkler (dengan Menara Air) di dekat lahan.' });
      } else if (e.type === 'garage') {
        const t = s.trucks.find((x) => x.garageId === e.id);
        if (t?.noRoad) add({ sev: 2, entityId: e.id, title: 'Garasi tanpa akses jalan', reason: 'Truk tidak bisa keluar.', fix: 'Bangun jalan yang menempel ke garasi dan tersambung ke gudang.' });
      }
    }
    for (const p of g.vehicles.problems()) add({ sev: 2, title: p.title, reason: p.v.msg || '', fix: p.fix });
    const idle = s.workers.filter((w) => w.state === 'idle' && w.idleMs > 15000 && w.task !== 'idle');
    if (idle.length) add({ sev: 1, title: `${idle.length} pekerja menganggur`, reason: idle[0].msg, fix: 'Ubah tugas pekerja di menu Pekerja atau tambah lahan/pabrik.' });
    const blocked = s.workers.filter((w) => w.blockedPath);
    if (blocked.length) add({ sev: 2, title: 'Jalur pekerja terhambat', reason: `${blocked.length} pekerja tidak bisa mencapai tujuan.`, fix: 'Pastikan ada celah jalan/tanah kosong antara lahan, bangunan, dan gudang.' });
    const unconnectedMachines = Object.values(s.entities).filter((e) => isMachine(e.type) && e.type === 'auto_harvester' && !g.grid.hasRoadAccess(e) && !s.workers.some((w) => w.task === 'transport'));
    if (unconnectedMachines.length) add({ sev: 1, title: 'Pemanen tanpa pengangkut', reason: 'Hasil pemanen otomatis harus diangkut.', fix: 'Sambungkan pemanen ke jalan (untuk truk) atau tugaskan pekerja Angkut.' });
    // reset jejak idle setiap pemeriksaan agar ukuran relatif
    for (const w of s.workers) if (w.state !== 'idle') w.idleMs = 0;
    this.list = out.sort((a, b) => b.sev - a.sev);
  }
}
