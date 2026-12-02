// Isi tutorial interaktif FIELDVERSE: 9 misi, masing-masing dengan checklist langkah.
// Setiap langkah selesai berdasarkan kejadian nyata di game (counter/flag dari event & aksi UI)
// atau kondisi state game — tidak ada penanda selesai palsu.
//
// Field langkah:
//   text   : instruksi (apa yang dilakukan)
//   how    : kontrol yang ditekan (desktop / HP)
//   check  : (game, tut) => boolean
//   ui     : selector tombol yang di-highlight
//   world  : jenis target 3D yang ditandai (lihat TutorialSystem.worldTargets)
//   done   : pesan popup saat langkah selesai
//   ack    : langkah informasi yang selesai lewat tombol "Mengerti"

const C = (k, n = 1) => (g, t) => (t.counters[k] || 0) >= n;
const F = (k) => (g, t) => !!t.flags[k];

export const TUTORIAL = [
  {
    id: 'm1', title: 'Selamat Datang di FIELDVERSE', reward: 30,
    goal: 'Kamu adalah Farm Manager. Tujuanmu: membangun pertanian kecil ini menjadi perusahaan agribisnis terbesar di lembah.',
    steps: [
      { id: 'walk', text: 'Gerakkan Farm Manager beberapa langkah', how: 'Keyboard: W A S D (Shift = lari) · Mouse: klik kanan tanah · HP: joystick kiri bawah', check: (g, t) => (t.counters.walk || 0) >= 4, world: 'manager', ui: '#joystick:not([hidden]) .joy-base', done: 'Bagus! Manajer bisa berjalan ke mana saja: ladang, gudang, sampai Pasar Desa.' },
      { id: 'pan', text: 'Geser kamera untuk melihat sekeliling', how: 'Seret layar/klik kiri di tanah kosong · tombol panah · HP: geser satu jari', check: F('camPan'), done: 'Kamera bisa digeser bebas. Tombol 🎥 Ikuti mengembalikannya ke Manajer.' },
      { id: 'zoom', text: 'Perbesar atau perkecil kamera', how: 'Roda mouse atau + / − · HP: cubit dengan dua jari', check: F('camZoom'), done: 'Mantap! Q/E memutar kamera 90° di keyboard.' },
    ],
  },
  {
    id: 'm2', title: 'Bangun Pertanian Pertamamu', reward: 40,
    goal: 'Lahan tanam adalah sumber penghasilan utama. Makin banyak lahan, makin besar panen.',
    steps: [
      { id: 'openBuild', text: 'Buka menu Bangun', how: 'Tombol 🏗️ Bangun di menu bawah (atau tombol B)', check: F('openBuild'), ui: '[data-act="tool"][data-a="build"]', done: 'Menu Bangun berisi lahan, jalan, gudang, irigasi, mesin, dan pabrik.' },
      { id: 'pickField', text: 'Pilih "Lahan Tanam"', how: 'Kategori Pertanian → Pilih & taruh', check: F('pickField'), ui: '[data-act="buildType"][data-a="field"]', done: 'Pratinjau hijau = bisa ditaruh, merah = tidak bisa.' },
      { id: 'rotate', text: 'Coba putar pratinjau bangunan', how: 'Tombol R, atau tombol ⟳ Putar di bawah layar', check: F('rotate'), ui: '#build-bar [data-act="buildRotate"]', done: 'Bangunan persegi panjang seperti gudang perlu diputar agar pas.' },
      { id: 'build3', text: 'Taruh 3 petak lahan baru', how: 'Klik/ketuk tanah kosong di wilayahmu (bisa diseret)', check: C('fields', 3), progress: (g, t) => [Math.min(3, t.counters.fields || 0), 3], world: 'buildArea', done: 'Tiga lahan baru siap ditanami!' },
      { id: 'cancel', text: 'Selesai membangun (batalkan mode bangun)', how: 'Esc, klik kanan, atau tombol ✕ Selesai di bawah layar', check: F('cancelBuild'), ui: '#build-bar [data-act="buildDone"]', done: 'Kembali ke mode Pilih. Objek bisa dipindah/diputar/dihapus dengan memilihnya.' },
    ],
  },
  {
    id: 'm3', title: 'Benih Pertamamu', reward: 40,
    goal: 'Setiap tanaman punya waktu tumbuh dan harga berbeda. Wortel tumbuh dalam 10 menit.',
    steps: [
      { id: 'openPlant', text: 'Buka menu Tanam', how: 'Tombol 🌱 Tanam di menu bawah', check: F('openPlant'), ui: '[data-act="tool"][data-a="plant"]', done: 'Menu Tanam menampilkan waktu tumbuh, harga bibit, dan hasil tiap tanaman.' },
      { id: 'pickCarrot', text: 'Pilih benih Wortel 🥕', how: 'Tombol "Tanam ini" pada kartu Wortel', check: F('pickCarrot'), ui: '[data-act="plantCrop"][data-a="carrot"]', done: 'Benih wortel dipilih. Sekarang tanam di lahan kosong.' },
      { id: 'plantCarrot', text: 'Tanam wortel di 2 lahan kosong', how: 'Klik/ketuk atau seret di atas lahan kosong yang ditandai', check: C('carrot', 2), progress: (g, t) => [Math.min(2, t.counters.carrot || 0), 2], world: 'emptyFields', done: 'Wortel tertanam! Lihat tunasnya tumbuh di lahan.' },
    ],
  },
  {
    id: 'm4', title: 'Rawat Tanamanmu', reward: 40,
    goal: 'Tanaman yang dirawat tumbuh lebih cepat dan menghasilkan panen berkualitas lebih tinggi.',
    steps: [
      { id: 'water', text: 'Siram lahan yang sedang tumbuh', how: 'Dekatkan Manajer ke lahan, lalu tekan F atau tombol Aksi (💧 Siram)', check: C('watered'), world: 'unwatered', ui: '#mgr-act', done: 'Disiram! Tanaman tumbuh 25% lebih cepat selama 4 menit dan kualitas naik.' },
      { id: 'inspect', text: 'Pilih lahan bertanaman untuk melihat pertumbuhannya', how: 'Klik/ketuk lahan yang sedang tumbuh', check: F('inspectCrop'), world: 'growing', done: 'Panel lahan menunjukkan tahap, sisa waktu, kecepatan tumbuh, kualitas, dan perkiraan hasil.' },
      { id: 'learn', text: 'Pelajari faktor pertumbuhan', how: 'Baca ringkasan di bawah lalu tekan "Mengerti"', ack: true, check: F('ackGrowth'),
        info: ['Waktu tumbuh: Selada 5 mnt, Wortel 10, Jagung 20, Tomat 25, Padi 30, Gandum 35, Stroberi 40.', 'Irigasi (Menara Air + Sprinkler) dan siraman mempercepat tumbuh & menaikkan kualitas ★.', 'Pupuk menambah ★ kualitas. Riset Bibit Unggul menambah hasil panen 15%.', 'Tombol 3× di kanan atas mempercepat waktu.'], done: 'Sekarang kamu tahu cara membuat panen lebih cepat dan lebih banyak.' },
    ],
  },
  {
    id: 'm5', title: 'Panen Pertama', reward: 60,
    goal: 'Hasil panen masuk ke gudang dan bisa dijual atau diolah di pabrik.',
    steps: [
      { id: 'wait', text: 'Tunggu sampai tanaman siap panen', how: 'Lihat sisa waktu di panel lahan · tombol 3× mempercepat waktu', check: (g, t) => g.fieldsReady() > 0 || (t.counters.harvest || 0) > 0, world: 'growing', progressText: (g) => readyText(g), done: 'Tanamanmu siap dipanen! Lahan yang siap ditandai ✓.' },
      { id: 'harvest', text: 'Panen lahan yang sudah siap', how: 'Alat 🧺 Panen lalu klik lahan · atau Manajer + F (hasil +10%)', check: C('harvest'), world: 'ready', ui: '[data-act="tool"][data-a="harvest"]', done: null },
    ],
  },
  {
    id: 'm6', title: 'Jual Hasil Panenmu', reward: 50,
    goal: 'Uang dipakai untuk membangun, membeli bibit, meriset teknologi, dan merekrut pekerja.',
    steps: [
      { id: 'openMarket', text: 'Buka menu Pasar dan lihat papan harga', how: 'Menu ☷ Lainnya → 🏪 Pasar', check: F('openMarket'), ui: '[data-act="panel"][data-a="market"]', done: 'Papan harga menunjukkan harga kios, harga pengepul, tren, dan tanaman paling untung.' },
      { id: 'sell', text: 'Jual hasil panen', how: 'Cepat: Pasar → Jual ke pengepul (85%) · Untung: bawa ke kios Pasar Desa (100%+)', check: C('sold'), ui: '[data-act="tab"][data-a="sell"]', done: null },
    ],
  },
  {
    id: 'm7', title: 'Kelola Pertanian', reward: 50,
    goal: 'Pengelola yang baik selalu tahu isi gudang, biaya, dan rencana tanam.',
    steps: [
      { id: 'openInv', text: 'Periksa stok di menu Gudang', how: 'Tombol 📦 Gudang di menu bawah', check: F('openInventory'), ui: '[data-act="panel"][data-a="inventory"]', done: 'Gudang punya kapasitas. Kalau penuh, panen & produksi tertahan.' },
      { id: 'visitWh', text: 'Datangi gudang dengan Manajer lalu buka', how: 'Jalan ke gudang yang ditandai, tekan F atau tombol Aksi (📦)', check: C('storageOpen'), world: 'warehouse', ui: '#mgr-act', done: 'Dari sini Manajer memuat barang untuk dibawa ke Pasar Desa, atau menyetor barang.' },
      { id: 'plan', text: 'Atur "Tanaman rencana" pada sebuah lahan', how: 'Pilih lahan → baris Tanaman rencana → pilih tanaman', check: F('setPlan'), world: 'fields', done: 'Pekerja Tani & mesin akan menanam ulang lahan itu secara otomatis.' },
      { id: 'eff', text: 'Lihat biaya operasional di Laporan Efisiensi', how: 'Menu ☷ Lainnya → 📊 Efisiensi', check: F('openEfficiency'), ui: '[data-act="panel"][data-a="efficiency"]', done: 'Laporan ini menunjukkan pendapatan, biaya (bibit, gaji, produksi), dan saran perbaikan.' },
    ],
  },
  {
    id: 'm8', title: 'Kembangkan Usahamu', reward: 80,
    goal: 'Perusahaan besar butuh teknologi, lahan baru, dan pembeli tetap. Semuanya dibuka bertahap seiring naiknya level.',
    steps: [
      { id: 'research', text: 'Buka menu Riset dan lihat persyaratannya', how: 'Menu ☷ Lainnya → 🔬 Riset', check: F('openResearch'), ui: '[data-act="panel"][data-a="research"]', done: 'Riset butuh Kantor Riset (level 3). Kumpulkan modal untuk membangunnya.' },
      { id: 'region', text: 'Buka menu Wilayah (lahan baru)', how: 'Menu ☷ Lainnya → 🗺️ Wilayah', check: F('openExpansion'), ui: '[data-act="panel"][data-a="expansion"]', done: 'Ada 8 wilayah dengan bonus tanaman berbeda. Wilayah pertama terbuka di level 5.' },
      { id: 'contract', text: 'Terima satu kontrak pengiriman', how: 'Tombol 📜 Kontrak → Terima kontrak (penawaran baru datang tiap ±45 detik)', check: C('contractAccepted'), ui: '[data-act="panel"][data-a="contracts"]', done: 'Kontrak memberi hadiah lebih besar dari pasar bila barang dikirim sebelum tenggat.' },
    ],
  },
  {
    id: 'm9', title: 'Rencana Jangka Panjang', reward: 100,
    goal: 'Pekerja, pabrik, dan mesin otomatis akan terbuka bertahap. Kenali dulu fiturnya supaya bisa menabung dengan rencana.',
    steps: [
      { id: 'workers', text: 'Buka menu Pekerja dan lihat syaratnya', how: 'Menu ☷ Lainnya → 👷 Pekerja', check: F('openWorkers'), ui: '[data-act="panel"][data-a="workers"]', done: 'Pekerja terbuka di level 4 setelah membangun Rumah Pekerja (F$ 600). Gaji F$ 6/menit per orang.' },
      { id: 'prod', text: 'Buka menu Produksi & Mesin', how: 'Menu ☷ Lainnya → 🏭 Produksi', check: F('openProduction'), ui: '[data-act="panel"][data-a="production"]', done: 'Pabrik mengolah hasil panen menjadi produk mahal. Mesin otomatis menanam & memanen tanpa pekerja.' },
      { id: 'goals', text: 'Lihat daftar misi lanjutan', how: 'Menu ☷ Lainnya → 🎯 Misi', check: F('openGoals'), ui: '[data-act="panel"][data-a="goals"]', done: 'Misi lanjutan memandu dari fase awal sampai kerajaan pertanian. Tekan "Cara?" di panel misi untuk langkah lengkap.' },
    ],
  },
];

function readyText(g) {
  let best = Infinity;
  for (const f of Object.values(g.state.entities)) if (f.type === 'field' && f.crop && !g.crops.isReady(f)) best = Math.min(best, g.crops.remaining(f) / Math.max(1, g.state.speed));
  if (best === Infinity) return g.fieldsReady() ? '' : 'Belum ada tanaman yang tumbuh — tanam dulu lewat menu 🌱 Tanam.';
  const s = Math.ceil(best / 1000); return `Lahan tercepat siap dalam ${s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}d` : `${s}d`}`;
}
