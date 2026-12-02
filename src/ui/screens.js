import { escapeHtml as esc, formatDuration } from '../core/utils.js';

export function confirm(text) {
  return `<h3>Konfirmasi</h3><p>${esc(text)}</p><div class="row end"><button class="btn" data-act="confirmNo">Batal</button><button class="btn primary" data-act="confirmYes">Ya, lanjutkan</button></div>`;
}

export function pause(ui) {
  return `<h3>Permainan dijeda</h3><div class="menu-col">
    <button class="btn primary" data-act="resume">Lanjutkan bermain</button>
    <button class="btn" data-act="saveNow">Simpan sekarang</button>
    <button class="btn" data-act="settings">Pengaturan</button>
    <button class="btn" data-act="howto">Cara bermain</button>
    <button class="btn danger" data-act="quitMenu">Simpan & kembali ke menu utama</button></div>
    <p class="note">Progres disimpan otomatis setiap ${ui.settings.autosave} detik dan saat tab ditutup.</p>`;
}

export function settings(ui) {
  const s = ui.settings;
  const sel = (key, opts) => `<select data-setting="${key}">${opts.map(([v, n]) => `<option value="${v}" ${String(s[key]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  return `<h3>Pengaturan</h3>
    <div class="form">
      <label>Volume musik <input type="range" min="0" max="1" step="0.05" value="${s.music}" data-setting="music"></label>
      <label>Volume efek suara <input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-setting="sfx"></label>
      <label>Bayangan ${sel('shadows', [['off', 'Mati'], ['low', 'Rendah'], ['high', 'Tinggi']])}</label>
      <label>Kualitas render ${sel('quality', [['low', 'Rendah (performa)'], ['medium', 'Sedang'], ['high', 'Tinggi']])}</label>
      <label>Simpan otomatis ${sel('autosave', [[15, 'Tiap 15 dtk'], [30, 'Tiap 30 dtk'], [60, 'Tiap 60 dtk'], [120, 'Tiap 2 mnt']])}</label>
      <label class="toggle"><input type="checkbox" data-setting="showGrid" ${s.showGrid ? 'checked' : ''}> Selalu tampilkan grid</label>
      <label class="toggle"><input type="checkbox" data-setting="effects" ${s.effects ? 'checked' : ''}> Efek partikel & teks melayang</label>
      <label class="toggle"><input type="checkbox" data-setting="showFps" ${s.showFps ? 'checked' : ''}> Tampilkan FPS</label>
      <label class="toggle"><input type="checkbox" data-setting="minimap" ${s.minimap ? 'checked' : ''}> Tampilkan mini-map</label>
      <label>Jumlah warga desa ${sel('npc', [['few', 'Sedikit (12, ringan)'], ['normal', 'Normal (22)'], ['many', 'Ramai (30)']])}</label>
      <label>Joystick layar sentuh ${sel('joystick', [['auto', 'Otomatis (HP/tablet)'], ['on', 'Selalu tampil'], ['off', 'Sembunyikan']])}</label>
      <label>Sensitivitas joystick <input type="range" min="0.6" max="1.6" step="0.1" value="${s.joySens}" data-setting="joySens"></label>
    </div>
    <h4>Tutorial</h4>
    <div class="row wrap"><button class="btn sm" data-act="tutReplay">↺ Ulangi tutorial dari awal</button><button class="btn sm" data-act="howto">Cara bermain (ringkas)</button></div>
    <p class="note">Mengulang tutorial tidak menghapus progres pertanianmu.</p>
    <h4>Data save</h4>
    <div class="row wrap"><button class="btn sm" data-act="exportSave">Ekspor save (.json)</button><button class="btn sm danger" data-act="deleteSave">Hapus save</button></div>
    <textarea id="import-text" placeholder="Tempel isi file save di sini untuk impor..."></textarea>
    <div class="row wrap"><button class="btn sm" data-act="importSave">Impor save</button></div>
    <div class="row end"><button class="btn primary" data-act="modalClose">Tutup</button></div>`;
}

const TUT = [
  ['Selamat datang di FIELDVERSE', 'Kamu memimpin perusahaan pertanian yang baru berdiri. Mulai dari lahan kecil, bangun rantai produksi, otomatiskan pekerjaan, dan kuasai seluruh lembah. Misi di kiri atas selalu menunjukkan langkah berikutnya.'],
  ['Desa & Pasar', 'Ikuti jalan desa ke timur untuk menemukan Desa Fieldverse: pasar dengan kios, pemukiman warga, taman, dan dealer kendaraan. Muat barang di gudang (F di dekat gudang), bawa ke kios pasar, lalu jual dengan harga penuh. Warga bertanda ❗ butuh barang dan memberi hadiah. Mini-map di kanan atas menunjukkan semua lokasi penting.'],
  ['Farm Manager', 'Kamu adalah Farm Manager (jaket hijau, cincin & penanda emas). Jalan dengan WASD, berlari dengan Shift, atau klik kanan tanah tujuan. Di HP: joystick kiri bawah (dorong penuh = berlari) atau ketuk ganda tanah. Tekan F / tombol Aksi untuk memanen (+10%), menanam, menyiram, memperbaiki mesin, membuka gudang, berbicara dengan warga, menjual di kios, dan naik kendaraan. Pekerja di dekatmu bekerja 15% lebih cepat.'],
  ['Kamera', 'Kamera mengikuti Manajer (tombol Ikuti / C). Seret klik kiri di mode Pilih atau seret klik kanan untuk menggeser bebas, gulir mouse untuk zoom, Q/E memutar 90°, tombol panah menggeser. Di HP: geser layar dengan satu jari untuk menggeser kamera, cubit dua jari untuk zoom. Ketuk mini-map untuk melompat ke suatu lokasi (M untuk memperbesar).'],
  ['Menanam & memanen', 'Pilih alat Tanam lalu pilih tanaman, kemudian klik atau seret di lahan kosong. Tanaman tetap tumbuh walau game ditutup. Saat muncul tanda ✓, gunakan alat Panen atau klik lahan dua kali. Hasil masuk gudang.'],
  ['Menjual & kontrak', 'Jual di kios Pasar Desa untuk harga penuh, atau lewat menu Pasar ke pengepul (85%) tanpa perlu pergi. Papan harga menunjukkan barang paling menguntungkan. Harga berubah mengikuti permintaan dan tren. Kontrak memberi hadiah lebih besar bila kamu mengirim barang sebelum tenggat.'],
  ['Membangun & tata letak', 'Menu Bangun berisi lahan, jalan, gudang, irigasi, mesin, dan pabrik. Pilih objek untuk Memindahkan, Memutar (R), atau Menghapus. Tata letak penting: pekerja 2x lebih cepat di jalan, pabrik butuh jalan ke gudang, dan gudang yang jauh memperlama angkutan.'],
  ['Pekerja, pabrik & otomatisasi', 'Rekrut pekerja di Rumah Pekerja dan beri tugas: Tani, Angkut, Operator pabrik, atau Montir. Pekerja naik level dari pengalaman atau pelatihan. Riset membuka pabrik, mesin otomatis, truk, dan konveyor. Panel Masalah (kanan atas) memberi tahu apa yang macet beserta solusinya.'],
];
export function tutorial(ui) {
  const i = Math.max(0, Math.min(TUT.length - 1, ui.tutStep || 0));
  const [title, text] = TUT[i];
  return `<div class="tut-step">Langkah ${i + 1} dari ${TUT.length}</div><h3>${title}</h3><p>${text}</p>
    <div class="dots">${TUT.map((_, k) => `<span class="${k === i ? 'on' : ''}"></span>`).join('')}</div>
    <div class="row end">${i > 0 ? `<button class="btn" data-act="tut" data-a="${i - 1}">Kembali</button>` : `<button class="btn" data-act="tutDone">Lewati</button>`}
    ${i < TUT.length - 1 ? `<button class="btn primary" data-act="tut" data-a="${i + 1}">Berikutnya</button>` : `<button class="btn primary" data-act="tutDone">Mulai bertani</button>`}</div>`;
}

export function offline(rep, warning) {
  return `<h3>Selamat datang kembali!</h3><p>Kamu pergi selama <b>${formatDuration(rep.ms)}</b>. Selama itu:</p>
    <ul class="list"><li>${rep.totalReady} lahan siap panen</li>
    ${rep.harvested ? `<li>Mesin memanen ${rep.harvested} unit</li>` : ''}
    ${rep.produced ? `<li>Pabrik otomatis menghasilkan ${rep.produced} produk</li>` : ''}
    ${rep.researched ? `<li>${rep.researched} riset selesai</li>` : ''}
    <li>Pekerja beristirahat (tidak digaji) saat kamu offline.</li></ul>
    ${warning ? `<p class="warnbox">${esc(warning)}</p>` : ''}
    <div class="row end"><button class="btn primary" data-act="modalClose">Lanjutkan</button></div>`;
}

// Sambutan permainan baru: mulai atau lewati tutorial interaktif
export function welcome() {
  return `<div class="welcome"><div class="tut-step">MISI 01 · SELAMAT DATANG</div><h3>Selamat datang di FIELDVERSE!</h3>
    <p>Kamu adalah <b>Farm Manager</b> sebuah perusahaan pertanian kecil. Tanam, panen, jual, lalu kembangkan menjadi perusahaan agribisnis terbesar di lembah.</p>
    <p>Panel misi di kiri atas akan memandu langkah demi langkah. Tombol atau objek yang perlu kamu pakai akan ditandai dengan cincin emas.</p>
    <ul class="list"><li>Komputer: <b>W A S D</b> berjalan, <b>F</b> berinteraksi, roda mouse untuk zoom</li><li>HP: <b>joystick</b> kiri bawah, tombol <b>Aksi</b> kanan bawah, cubit untuk zoom</li></ul>
    <div class="row end"><button class="btn" data-act="tutWelcomeSkip">Lewati tutorial</button><button class="btn primary" data-act="tutStart">Mulai tutorial</button></div></div>`;
}
