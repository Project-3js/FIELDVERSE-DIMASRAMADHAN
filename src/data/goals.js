// Rantai misi lanjutan (setelah tutorial), dibagi 4 fase: Awal → Menengah → Lanjut → Akhir.
// Setiap misi punya: alasan (why), progres nyata (check → [nilai, target]), hadiah, dan
// guide(g) → langkah kontekstual yang membaca kondisi game: persyaratan (level/uang/riset/bangunan)
// muncul lebih dulu bila belum terpenuhi, lengkap dengan lokasi menu dan tombol yang di-highlight.
import { BUILDINGS, CATEGORIES, isMachine } from './buildings.js';
import { RESEARCH } from './research.js';
import { REGIONS } from './regions.js';
import { ITEMS } from './items.js';
import { STALLS } from './town.js';
import { WORKER_HIRE_COST } from '../core/constants.js';

const fmt = (n) => `F$ ${Math.round(n).toLocaleString('id-ID')}`;
const catName = (c) => CATEGORIES.find((x) => x.id === c)?.name || c;
const ents = (g) => Object.values(g.state.entities);
const fieldsOf = (g) => ents(g).filter((e) => e.type === 'field');
const PANEL = (name) => `[data-act="panel"][data-a="${name}"]`;

// ---------- Pembangun langkah ----------
const L = {
  level(g, lv, done = false) {
    return { text: `Capai level ${lv}`, where: `Level sekarang ${g.state.level}. XP datang dari panen, penjualan, kontrak, permintaan warga, dan misi.`, done: done || g.state.level >= lv, req: true, progress: [Math.min(g.state.level, lv), lv] };
  },
  money(g, amount, what, done = false) {
    const ok = done || g.state.money >= amount;
    return { text: `Siapkan ${fmt(amount)} untuk ${what}`, where: ok ? 'Uang sudah cukup.' : `Kurang ${fmt(amount - g.state.money)}. Jual hasil panen di kios Pasar Desa atau lewat menu 🏪 Pasar.`, done: ok, req: true, ui: ok ? null : [PANEL('market')] };
  },
  research(g, id) {
    const r = RESEARCH[id]; const has = g.research.has(id);
    const cur = g.state.currentResearch?.id === id ? ` · ${Math.round(g.state.currentResearch.progress / g.state.currentResearch.total * 100)}%` : '';
    return { text: `Riset ${r.name}${cur}`, where: `☷ Lainnya → 🔬 Riset → kartu "${r.name}" → Mulai riset (${fmt(r.cost)}, level ${r.level}${r.req.length ? `, butuh ${r.req.map((q) => RESEARCH[q].name).join(', ')}` : ''})`, done: has, req: true, ui: ['[data-act="research"][data-a="' + id + '"]', PANEL('research')] };
  },
  build(g, type, n = 1, extra = '') {
    const d = BUILDINGS[type]; const have = g.countType(type);
    return { text: `Bangun ${d.name}${n > 1 ? ` (${Math.min(have, n)}/${n})` : ''}`, where: `🏗️ Bangun (menu bawah) → tab ${catName(d.cat)} → ${d.name} (${fmt(g.buildCost(type))}) → Pilih & taruh → klik tanah yang pratinjaunya hijau${extra}`, done: have >= n, ui: [`[data-act="buildType"][data-a="${type}"]`, `[data-act="tab"][data-a="${d.cat}"]`, '[data-act="tool"][data-a="build"]'] };
  },
  // Syarat lengkap sebuah bangunan: level → riset → uang → bangun
  building(g, type, n = 1, extra = '') {
    const d = BUILDINGS[type]; const built = g.countType(type) >= n; const out = [];
    if (d.level > 1) out.push(L.level(g, d.level, built));
    if (d.unlock) { const st = L.research(g, d.unlock); if (built) st.done = true; out.push(st); }
    out.push(L.money(g, g.buildCost(type), d.name, built));
    out.push(L.build(g, type, n, extra));
    return out;
  },
  tip(text, where, done = false) { return { text, where, done, tip: true }; },
};

const marketZone = (g) => { const m = g.state.manager; return m.x >= 37 && m.x <= 49 && m.z >= 2 && m.z <= 14; };
const bagCount = (g) => g.manager.containers().reduce((a, c) => a + Object.values(c).reduce((x, y) => x + y, 0), 0);
const distinctCrops = (g) => new Set(fieldsOf(g).filter((f) => f.crop).map((f) => f.crop)).size;
const anyProductionType = (g) => ents(g).filter((e) => BUILDINGS[e.type]?.recipe);
const cheapestRegion = (g) => REGIONS.map((r, i) => ({ r, i })).filter(({ i }) => !g.expansion.isOwned(i) && g.expansion.adjacentOwned(i) && !REGIONS[i].corner).sort((a, b) => a.r.cost - b.r.cost)[0];

export const PHASES = { early: 'Fase Awal · Membangun Pertanian', mid: 'Fase Menengah · Operasional', adv: 'Fase Lanjut · Mengelola Perusahaan', end: 'Fase Akhir · Kerajaan Pertanian' };

export const GOALS = [
  // ===================== FASE AWAL =====================
  { id: 'e_fields', phase: 'early', title: 'Perluas ladang menjadi 6 lahan', reward: 120, xp: 25,
    why: 'Lebih banyak lahan berarti panen lebih besar. Harga lahan naik setelah lahan ke-4, jadi rencanakan uangmu.',
    check: (g) => [g.countType('field'), 6],
    guide: (g) => [L.money(g, g.buildCost('field'), 'lahan berikutnya', g.countType('field') >= 6), L.build(g, 'field', 6), L.tip('Tanami lahan baru', '🌱 Tanam → pilih tanaman → klik lahan kosong', fieldsOf(g).every((f) => f.crop))] },
  { id: 'e_harvest', phase: 'early', title: 'Panen 60 unit hasil bumi', reward: 120, xp: 30,
    why: 'Modal awal perusahaan datang dari panen yang rutin. Tanaman lama tumbuh lebih untung per menit.',
    check: (g) => [g.state.stats.harvested, 60],
    guide: (g) => [L.tip('Pastikan semua lahan ditanami', '🌱 Tanam (menu bawah) → pilih tanaman → klik/seret di lahan kosong', fieldsOf(g).every((f) => f.crop) || g.state.stats.harvested >= 60),
      { text: `Panen lahan yang siap (${Math.min(g.state.stats.harvested, 60)}/60 unit)`, where: '🧺 Panen lalu klik lahan bertanda ✓, atau dekati dengan Manajer dan tekan F (hasil +10%)', done: g.state.stats.harvested >= 60, ui: ['[data-act="tool"][data-a="harvest"]'], world: 'ready' }] },
  { id: 'e_market', phase: 'early', title: 'Jual 15 barang di kios Pasar Desa', reward: 150, xp: 35,
    why: 'Kios membayar harga penuh (+5% kios khusus, +5% siang hari). Pengepul di menu Pasar hanya 85%.',
    check: (g) => [g.state.stats.stallSales || 0, 15],
    guide: (g) => { const done = (g.state.stats.stallSales || 0) >= 15; return [
      { text: 'Muat hasil panen ke tas Manajer', where: 'Jalan ke gudang → tekan F (atau tombol Aksi 📦) → Muat → Maks. Tas memuat 20 unit.', done: done || bagCount(g) > 0 || marketZone(g), ui: ['#mgr-act'], world: 'warehouse' },
      { text: 'Pergi ke Pasar Desa', where: 'Ikuti jalan desa ke timur, atau 🏪 Pasar → 🧭 Pergi ke Pasar Desa. Lokasinya ditandai 🏪 di mini-map.', done: done || marketZone(g), ui: [PANEL('market')], world: 'market' },
      { text: `Jual di kios (${Math.min(g.state.stats.stallSales || 0, 15)}/15)`, where: 'Dekati kios yang membeli barangmu → F → atur jumlah → Jual. Grosir di gedung pasar buka 24 jam.', done, ui: ['#mgr-act'], world: 'market' }]; } },
  { id: 'e_capital', phase: 'early', title: 'Kumpulkan modal F$ 1.500', reward: 100, xp: 30,
    why: 'Fase berikutnya butuh investasi besar: Kantor Riset (F$ 900) dan Gudang kedua (F$ 500). Menabung dulu!',
    check: (g) => [Math.floor(g.state.money), 1500],
    guide: (g) => [L.tip('Jual hasil panen dengan harga terbaik', 'Bawa ke kios Pasar Desa; cek 🏪 Pasar → Papan harga untuk barang yang sedang mahal', false),
      L.tip('Penuhi permintaan warga & kontrak', 'Warga bertanda ❗ di desa (menu 🏘️ Desa) dan 📜 Kontrak memberi hadiah di atas harga pasar', false),
      { text: `Saldo ${fmt(Math.min(g.state.money, 1500))} / ${fmt(1500)}`, where: 'Hindari membangun dekorasi atau lahan berlebihan sampai modal terkumpul', done: g.state.money >= 1500 }] },

  // ===================== FASE MENENGAH =====================
  { id: 'm_lab', phase: 'mid', title: 'Bangun Kantor Riset', reward: 150, xp: 40,
    why: 'Riset membuka tanaman baru, pabrik, mesin, dan bonus panen. Semua kemajuan teknologi dimulai di sini.',
    check: (g) => [g.countType('research_lab'), 1],
    guide: (g) => L.building(g, 'research_lab', 1, '. Kantor Riset berukuran 2×2.') },
  { id: 'm_research', phase: 'mid', title: 'Selesaikan riset pertama', reward: 200, xp: 50,
    why: 'Riset Serealia membuka Jagung & Gandum (bahan pabrik). Bibit Unggul I menambah hasil panen 15%.',
    check: (g) => [g.state.researched.length, 1],
    guide: (g) => { const cr = g.state.currentResearch; const done = g.state.researched.length > 0;
      const pick = ['cereals', 'seeds_1'].find((id) => g.research.check(id).ok) || 'cereals';
      return [
        { text: 'Kantor Riset sudah berdiri', where: 'Bangun dulu di 🏗️ Bangun → Infrastruktur bila belum ada', done: g.research.labs() > 0 || done, req: true, ui: ['[data-act="tool"][data-a="build"]'] },
        L.money(g, RESEARCH[pick].cost, `riset ${RESEARCH[pick].name}`, !!cr || done),
        { text: `Mulai riset (mis. ${RESEARCH[pick].name})`, where: '☷ Lainnya → 🔬 Riset → tab Tersedia → tombol "Mulai riset" pada kartu yang aktif', done: !!cr || done, ui: [`[data-act="research"][data-a="${pick}"]`, PANEL('research')] },
        { text: `Tunggu riset selesai${cr ? ` (${Math.round(cr.progress / cr.total * 100)}%)` : ''}`, where: 'Progres terlihat di 🔬 Riset. Riset tetap berjalan saat game ditutup; tombol 3× mempercepat waktu.', done }]; } },
  { id: 'm_storage', phase: 'mid', title: 'Tambah kapasitas gudang menjadi 240', reward: 150, xp: 40,
    why: 'Gudang penuh menghentikan panen dan produksi. Kapasitas besar membuatmu bisa menunggu harga bagus.',
    check: (g) => [Math.min(g.inventory.capacity(), 240), 240],
    guide: (g) => [...L.building(g, 'warehouse', 2, '. Taruh di dekat lahan & jalan agar angkutan cepat.')] },
  { id: 'm_irrigation', phase: 'mid', title: 'Aktifkan irigasi', reward: 250, xp: 60,
    why: 'Lahan yang tersiram sprinkler tumbuh 30% lebih cepat dan kualitas ★ naik, sehingga hasil panen bertambah.',
    check: (g) => [g.automation.activeSprinklers > 0 && fieldsOf(g).some((f) => f.irrigated) ? 1 : 0, 1],
    guide: (g) => { const sp = ents(g).filter((e) => e.type === 'sprinkler'); return [
      ...L.building(g, 'water_tower', 1, '. Menara Air adalah sumber air (radius 7 tile).'),
      { ...L.build(g, 'sprinkler', 1, '. Letakkan maksimal 7 tile dari Menara Air dan 2 tile dari lahan (lingkaran biru saat menaruh).'), req: false },
      { text: 'Pastikan sprinkler berstatus 💧 Aktif', where: sp.some((s) => !s.inRange) ? 'Ada sprinkler di luar jangkauan Menara Air — pindahkan lebih dekat (pilih → Pindahkan).' : 'Klik sprinkler → baris Air harus "💧 Aktif". Bila mati, tekan tombol Nyalakan.', done: g.automation.activeSprinklers > 0, world: 'sprinklers' },
      { text: 'Lahan dalam jangkauan ikut tersiram', where: 'Tanah lahan menjadi lebih gelap; panel lahan menulis "Irigasi: 💧 Ya"', done: fieldsOf(g).some((f) => f.irrigated) }]; } },
  { id: 'm_crops', phase: 'mid', title: 'Tanam 3 jenis tanaman sekaligus', reward: 200, xp: 50,
    why: 'Variasi tanaman membuka pasokan untuk kontrak dan pabrik, dan mengurangi risiko harga turun.',
    check: (g) => [distinctCrops(g), 3],
    guide: (g) => [{ ...L.research(g, 'cereals'), done: g.research.has('cereals') || distinctCrops(g) >= 3 },
      { text: `Tanam 3 jenis berbeda (${distinctCrops(g)}/3)`, where: '🌱 Tanam → pilih jenis lain (mis. Jagung/Gandum) → klik lahan kosong', done: distinctCrops(g) >= 3, ui: ['[data-act="tool"][data-a="plant"]'], world: 'emptyFields' }] },
  { id: 'm_contracts', phase: 'mid', title: 'Selesaikan 2 kontrak', reward: 250, xp: 60,
    why: 'Kontrak membayar 25–50% di atas harga pasar dan menaikkan reputasi (hadiah kontrak berikutnya lebih besar).',
    check: (g) => [g.state.stats.contracts, 2],
    guide: (g) => { const a = g.state.contracts.active; return [
      { text: 'Terima kontrak yang barangnya bisa kamu sediakan', where: '☷ Lainnya → 📜 Kontrak → Penawaran → Terima kontrak', done: a.length > 0 || g.state.stats.contracts >= 2, ui: [PANEL('contracts')] },
      { text: 'Kumpulkan barang di gudang', where: a.length ? a.map((c) => `${c.client}: butuh ${c.qty - c.delivered} ${ITEMS[c.item].name} (di gudang ${g.inventory.count(c.item)})`).join(' · ') : 'Tanam/olah barang yang diminta', done: a.some((c) => g.inventory.count(c.item) > 0) || g.state.stats.contracts >= 2 },
      { text: `Kirim sebelum tenggat (${Math.min(g.state.stats.contracts, 2)}/2)`, where: '📜 Kontrak → Aktif → Kirim dari gudang', done: g.state.stats.contracts >= 2, ui: ['[data-act="cdeliver"]', PANEL('contracts')] }]; } },

  // ===================== FASE LANJUT =====================
  { id: 'a_house', phase: 'adv', title: 'Buka sistem pekerja: bangun Rumah Pekerja', reward: 200, xp: 60,
    why: 'Pekerja Tani menanam, menyiram, dan memanen otomatis sehingga kamu bisa fokus mengelola perusahaan.',
    check: (g) => [g.countType('worker_house'), 1],
    guide: (g) => [...L.building(g, 'worker_house', 1, '. Satu rumah untuk 3 pekerja; dekorasi di sekitarnya menambah efisiensi.')] },
  { id: 'a_hire', phase: 'adv', title: 'Rekrut 2 pekerja dan pastikan mereka bekerja', reward: 300, xp: 70,
    why: 'Pekerja butuh gaji F$ 6/menit, jadi pastikan mereka benar-benar menghasilkan.',
    check: (g) => [g.state.workers.length >= 2 && g.state.workers.reduce((a, w) => a + (w.jobs || 0), 0) >= 3 ? 1 : 0, 1],
    guide: (g) => { const n = g.state.workers.length; const jobs = g.state.workers.reduce((a, w) => a + (w.jobs || 0), 0); return [
      L.money(g, WORKER_HIRE_COST, 'biaya rekrut', n >= 2),
      { text: `Rekrut pekerja (${Math.min(n, 2)}/2)`, where: '☷ Lainnya → 👷 Pekerja → Rekrut pekerja', done: n >= 2, ui: ['[data-act="hire"]', PANEL('workers')] },
      { text: 'Atur "Tanaman rencana" pada lahan', where: 'Klik lahan → Tanaman rencana → pilih tanaman. Pekerja Tani hanya menanam lahan yang punya rencana.', done: fieldsOf(g).some((f) => f.plannedCrop), world: 'fields' },
      { text: `Cek pekerja bekerja (${Math.min(jobs, 3)}/3 pekerjaan)`, where: '👷 Pekerja → status tiap pekerja (Menanam/Memanen/Menyimpan). Klik pekerja di dunia untuk detail.', done: jobs >= 3, world: 'workers' }]; } },
  { id: 'a_factory', phase: 'adv', title: 'Bangun pabrik pertama', reward: 350, xp: 80,
    why: 'Produk olahan bernilai jauh lebih tinggi: 3 Gandum (F$ 78) menjadi 1 Tepung (F$ 110).',
    check: (g) => [anyProductionType(g).length, 1],
    guide: (g) => { const built = anyProductionType(g).length > 0; const out = [];
      if (!built && !g.research.has('grain_processing') && !g.research.has('fertilizer_tech')) { out.push(L.research(g, 'cereals')); out.push(L.research(g, 'grain_processing')); }
      const type = g.research.has('grain_processing') || !g.research.has('fertilizer_tech') ? 'mill' : 'composter';
      out.push(L.money(g, g.buildCost(type), BUILDINGS[type].name, built));
      out.push({ ...L.build(g, type, 1, '. Sisi pabrik harus menempel ke Jalan yang tersambung ke gudang.'), done: built });
      out.push({ text: 'Periksa koneksi: "Jalan ✓"', where: 'Klik pabrik → baris Koneksi. Bila "Tidak terhubung", bangun Jalan dari pabrik ke gudang.', done: anyProductionType(g).some((e) => g.grid.isConnected(e)) });
      return out; } },
  { id: 'a_produce', phase: 'adv', title: 'Hasilkan 10 barang olahan', reward: 400, xp: 90,
    why: 'Rantai produksi baru berjalan bila ada bahan, operator, dan angkutan ke gudang.',
    check: (g) => [Object.values(g.state.stats.made || {}).reduce((a, n) => a + n, 0), 10],
    guide: (g) => { const f = anyProductionType(g)[0]; const r = f && BUILDINGS[f.type].recipe; const made = Object.values(g.state.stats.made || {}).reduce((a, n) => a + n, 0); return [
      { text: 'Tugaskan satu pekerja sebagai Operator', where: '👷 Pekerja → pilih pekerja → tombol Operator (terbuka setelah punya pabrik)', done: g.state.workers.some((w) => w.task === 'factory') || g.mods().autoProduction || made >= 10, ui: [PANEL('workers')] },
      { text: 'Sediakan bahan baku di gudang', where: r ? `Butuh ${Object.entries(r.in).map(([id, n]) => `${n} ${ITEMS[id].name} (punya ${g.inventory.count(id)})`).join(' + ')} per siklus` : 'Bangun pabrik dulu', done: !!r && Object.entries(r.in).every(([id, n]) => g.inventory.count(id) >= n) || made >= 10 },
      { text: 'Angkut hasil ke gudang', where: 'Tugaskan pekerja Angkut (👷 Pekerja), atau nanti pakai Garasi Truk/Konveyor', done: g.state.workers.some((w) => w.task === 'transport') || made >= 10 },
      { text: `Produksi berjalan (${Math.min(made, 10)}/10)`, where: '🏭 Produksi menampilkan status tiap pabrik dan alasan bila berhenti', done: made >= 10, ui: [PANEL('production')] }]; } },
  { id: 'a_region', phase: 'adv', title: 'Beli wilayah baru', reward: 400, xp: 90,
    why: 'Wilayah baru memberi ruang membangun dan bonus tumbuh untuk tanaman tertentu.',
    check: (g) => [g.state.unlockedChunks.length, 2],
    guide: (g) => { const c = cheapestRegion(g); const done = g.state.unlockedChunks.length >= 2; if (!c) return [{ text: 'Wilayah sudah dibeli', where: '', done: true }]; return [
      L.level(g, c.r.level, done), L.money(g, c.r.cost, c.r.name, done),
      { text: `Beli ${c.r.name}`, where: `☷ Lainnya → 🗺️ Wilayah → kartu "${c.r.name}" → Beli wilayah. ${c.r.desc}`, done, ui: [`[data-act="region"][data-a="${c.i}"]`, PANEL('expansion')] }]; } },
  { id: 'a_machine', phase: 'adv', title: 'Aktifkan mesin otomatis', reward: 400, xp: 90,
    why: 'Penanam Otomatis menanam ulang lahan tanpa pekerja dan tanpa gaji, hanya biaya perawatan kecil.',
    check: (g) => [ents(g).some((e) => isMachine(e.type) && e.enabled !== false && (e.status === 'working' || e.status === 'waiting')) ? 1 : 0, 1],
    guide: (g) => [...L.building(g, 'auto_planter', 1, '. Letakkan di tengah kelompok lahan (jangkauan radius 3).'),
      { text: 'Pastikan mesin menyala & punya bibit', where: 'Klik mesin → Status "Bekerja"/"Menunggu lahan". Bibit diambil dari lumbung atau dibeli otomatis.', done: ents(g).some((e) => isMachine(e.type) && e.enabled !== false && (e.status === 'working' || e.status === 'waiting')) }] },
  { id: 'a_logistics', phase: 'adv', title: 'Otomatiskan angkutan: Garasi Truk', reward: 400, xp: 90,
    why: 'Truk mengangkut hasil pabrik & mesin ke gudang lewat jalan, membebaskan pekerja Angkut.',
    check: (g) => [g.countType('garage'), 1],
    guide: (g) => [...L.building(g, 'garage', 1, '. Garasi harus menempel ke jalan yang tersambung ke gudang & pabrik.')] },
  { id: 'a_team', phase: 'adv', title: 'Kelola 6 pekerja dengan 3 tugas berbeda', reward: 600, xp: 120,
    why: 'Tim yang terspesialisasi (Tani, Operator, Angkut, Montir) membuat rantai produksi berjalan tanpa henti.',
    check: (g) => [g.state.workers.length >= 6 && new Set(g.state.workers.map((w) => w.task)).size >= 3 ? 1 : 0, 1],
    guide: (g) => [...L.building(g, 'worker_house', 2, '. 2 rumah = 6 pekerja.'),
      { text: `Rekrut sampai 6 pekerja (${Math.min(g.state.workers.length, 6)}/6)`, where: `👷 Pekerja → Rekrut (${fmt(WORKER_HIRE_COST)} per orang, gaji F$ 6/menit)`, done: g.state.workers.length >= 6, ui: ['[data-act="hire"]', PANEL('workers')] },
      { text: `Pakai 3 tugas berbeda (${new Set(g.state.workers.map((w) => w.task)).size}/3)`, where: '👷 Pekerja → tombol tugas: Tani, Angkut, Operator, Montir, Sopir', done: new Set(g.state.workers.map((w) => w.task)).size >= 3, ui: [PANEL('workers')] }] },

  // ===================== FASE AKHIR =====================
  { id: 'z_chain', phase: 'end', title: 'Produksi 10 Roti atau 10 Keju', reward: 1200, xp: 200,
    why: 'Roti dan Keju adalah produk paling bernilai: rantai Gandum→Tepung→Roti atau Jagung→Susu→Keju.',
    check: (g) => [Math.max(g.state.stats.made?.bread || 0, g.state.stats.made?.cheese || 0), 10],
    guide: (g) => { const breadPath = g.research.has('bakery') || !g.research.has('dairy'); return breadPath
      ? [L.research(g, 'grain_processing'), L.research(g, 'bakery'), { ...L.build(g, 'mill', 1), done: g.countType('mill') > 0 }, { ...L.build(g, 'bakery', 1), done: g.countType('bakery') > 0 }, { text: `Roti dibuat (${g.state.stats.made?.bread || 0}/10)`, where: 'Pastikan ada Operator di kedua pabrik dan Gandum cukup', done: (g.state.stats.made?.bread || 0) >= 10 }]
      : [L.research(g, 'dairy'), L.research(g, 'cheese'), { ...L.build(g, 'cow_barn', 1), done: g.countType('cow_barn') > 0 }, { ...L.build(g, 'cheese_factory', 1), done: g.countType('cheese_factory') > 0 }, { text: `Keju dibuat (${g.state.stats.made?.cheese || 0}/10)`, where: 'Kandang Sapi butuh Jagung; Pabrik Keju butuh 3 Susu', done: (g.state.stats.made?.cheese || 0) >= 10 }]; } },
  { id: 'z_value', phase: 'end', title: 'Capai nilai perusahaan F$ 60.000', reward: 1500, xp: 250,
    why: 'Nilai perusahaan = saldo + stok + 50% nilai bangunan. Investasi yang tepat menaikkan nilainya.',
    check: (g) => [Math.min(g.netWorth(), 60000), 60000],
    guide: (g) => [{ text: `Nilai sekarang ${fmt(g.netWorth())}`, where: '📊 Efisiensi menampilkan nilai perusahaan & arus kas', done: g.netWorth() >= 60000, ui: [PANEL('efficiency')] }, L.tip('Fokus pada produk olahan bernilai tinggi', 'Cek 🏪 Pasar → Papan harga', false)] },
  { id: 'z_challenge', phase: 'end', title: 'Selesaikan 3 kontrak tantangan 🏆', reward: 2000, xp: 300,
    why: 'Kontrak tantangan meminta jumlah besar dengan hadiah 30% lebih tinggi.',
    check: (g) => [g.state.stats.challengeDone || 0, 3],
    guide: (g) => [L.level(g, 6), { text: `Selesaikan kontrak bertanda 🏆 (${g.state.stats.challengeDone || 0}/3)`, where: '📜 Kontrak → penawaran bertanda 🏆 Tantangan → Terima → Kirim', done: (g.state.stats.challengeDone || 0) >= 3, ui: [PANEL('contracts')] }] },
  { id: 'z_regions', phase: 'end', title: 'Kuasai 5 wilayah', reward: 3000, xp: 400,
    why: 'Lahan luas dengan bonus wilayah adalah fondasi kerajaan pertanian.',
    check: (g) => [g.state.unlockedChunks.length, 5],
    guide: (g) => { const c = cheapestRegion(g); return [{ text: `Wilayah dimiliki ${g.state.unlockedChunks.length}/5`, where: c ? `Termurah berikutnya: ${c.r.name} (${fmt(c.r.cost)}, level ${c.r.level}) di 🗺️ Wilayah` : '🗺️ Wilayah', done: g.state.unlockedChunks.length >= 5, ui: [PANEL('expansion')] }]; } },
  { id: 'z_eff', phase: 'end', title: 'Capai skor efisiensi 80', reward: 2000, xp: 300,
    why: 'Perusahaan besar harus efisien: lahan selalu tertanam, gudang tidak penuh, pabrik lancar.',
    check: (g) => [g.state.workers.length >= 4 ? Math.min(g.efficiency.report().total, 80) : 0, 80],
    guide: (g) => [{ text: 'Minimal 4 pekerja', where: '👷 Pekerja', done: g.state.workers.length >= 4 }, { text: `Skor efisiensi ${g.efficiency.report().total}/80`, where: '📊 Efisiensi → ikuti tip 💡 pada aspek dengan skor rendah', done: g.efficiency.report().total >= 80, ui: [PANEL('efficiency')] }] },
  { id: 'z_empire', phase: 'end', title: 'Kerajaan Pertanian: 9 wilayah & pendapatan F$ 250.000', reward: 10000, xp: 1000,
    why: 'Tujuan akhir FIELDVERSE: menguasai seluruh lembah.',
    check: (g) => [(g.state.unlockedChunks.length >= 9 ? 1 : 0) + (g.state.stats.earned >= 250000 ? 1 : 0), 2],
    guide: (g) => [{ ...L.research(g, 'land_permit'), req: false }, { text: `Wilayah ${g.state.unlockedChunks.length}/9`, where: '🗺️ Wilayah (wilayah sudut butuh riset Izin Wilayah Lanjutan)', done: g.state.unlockedChunks.length >= 9, ui: [PANEL('expansion')] }, { text: `Total pendapatan ${fmt(g.state.stats.earned)} / ${fmt(250000)}`, where: '📊 Efisiensi', done: g.state.stats.earned >= 250000 }] },
];

// Tahap perusahaan (urut mengikuti alur progres baru)
export const STAGES = [
  { name: 'Lahan Kecil',               check: () => true },
  { name: 'Pertanian Berkembang',      check: (g) => g.countType('field') >= 6 },
  { name: 'Pertanian dengan Fasilitas',check: (g) => g.countType('water_tower') + g.countType('research_lab') >= 1 },
  { name: 'Pertanian dengan Pekerja',  check: (g) => g.state.workers.length >= 1 },
  { name: 'Pertanian dengan Pabrik',   check: (g) => g.countProduction() >= 1 },
  { name: 'Pertanian Otomatis',        check: (g) => g.countType('auto_planter') + g.countType('auto_harvester') + g.countType('garage') >= 2 },
  { name: 'Beberapa Wilayah',          check: (g) => g.state.unlockedChunks.length >= 2 },
  { name: 'Perusahaan Pertanian Besar',check: (g) => g.state.unlockedChunks.length >= 5 && g.countProduction() >= 4 && g.state.workers.length >= 8 },
];
export { STALLS };
