# Laporan Pengujian FIELDVERSE

Dokumen ini hanya mencatat pengujian yang benar-benar dijalankan selama pengembangan.

## 1. Pengujian logika otomatis (Node.js 22)

Perintah: `npm test` (file `tests/run-tests.mjs`). Hasil terakhir: **35 lulus, 0 gagal**.

| # | Pengujian |
|---|---|
| 1 | State permainan baru valid (saldo, lahan, gudang, kapasitas) |
| 2 | Alur inti: tanam → tumbuh 5 menit → panen → jual |
| 3 | Ekonomi: pembelian tanpa uang ditolak, tidak ada inventaris negatif |
| 4 | Validasi penempatan (tumpang tindih, wilayah terkunci), putar, pindah, hapus |
| 5 | Gudang penuh: panen ditolak dan tanaman tetap di lahan |
| 6 | Pekerja menanam, memanen, dan membawa hasil ke gudang |
| 7 | Riset membutuhkan Kantor Riset dan membuka tanaman |
| 8 | Pabrik + operator + pekerja angkut → produk masuk gudang |
| 9 | Pabrik berhenti saat bahan habis dan masalah terdeteksi |
| 10 | Penanam & pemanen otomatis, serta garasi menghasilkan 2 truk |
| 11 | Sprinkler hanya aktif bila dekat Menara Air; lahan teririgasi |
| 12 | Kontrak: terima → kirim → hadiah |
| 13 | Ekspansi: syarat level & bersebelahan |
| 14 | Save/load: roundtrip, backup, save termodifikasi ditolak → backup dipakai |
| 15 | Offline growth dari timestamp; jam mundur = 0; batas 72 jam |
| 16 | Misi dan level memberi hadiah |
| 17 | Laporan efisiensi 7 aspek |
| 18 | Truk mengangkut hasil pemanen otomatis ke gudang lewat jalan |
| 19 | Konveyor memindahkan hasil pabrik ke gudang secara instan |
| 20 | Farm Manager: gerak dengan input, berlari lebih cepat, ditahan bangunan, berjalan via pathfinding |
| 21 | Farm Manager: tanam → siram (+25% tumbuh) → panen (+10%) |
| 22 | Farm Manager: angkut buffer pabrik & setor otomatis di gudang, perbaiki mesin (biaya 50%) |
| 23 | Pekerja: menyiram, montir memperbaiki mesin, XP & level, pelatihan, bonus pengawasan +15%, tampilan unik |
| 24 | Migrasi save versi 1: Manajer dibuat, indeks misi & data pekerja disesuaikan |
| 25 | Jalan desa publik menghubungkan pertanian ke Pasar Desa melewati wilayah terkunci; tidak bisa dihapus; nama lokasi |
| 26 | Pasar fisik: muat 20 wortel dari gudang → berjalan ke kios → jual 7 (tas berkurang, uang bertambah sesuai total, harga kios > pengepul, kios salah kategori menolak, kios tutup malam, grosir 24 jam) |
| 27 | Siang–malam: jam & fase, bonus pasar ramai siang hari |
| 28 | Warga: berjalan sesuai jadwal, pedagang & pembeli di pasar, berkumpul & mengobrol di taman sore hari, pulang ke rumah malam hari |
| 29 | Permintaan warga & dialog: harus mendekat, barang diserahkan, hadiah diterima; pengusaha memberi kontrak sekali sehari |
| 30 | Truk Pikap: naik, muat 60 (batas kapasitas), berkendara ke dermaga pasar lewat jalan, tidak bisa masuk lahan, jual dari bak, turun |
| 31 | Traktor: memanen lahan siap (+10%) ke bak dan menanam ulang saat dilewati |
| 32 | Truk Antar: sopir naik, muat sesuai aturan kirim (menyisakan stok), jual di dermaga, kembali parkir di pertanian |
| 33 | Save/load v3 (tas, kendaraan, permintaan) & migrasi v2 → v3 |
| 34 | Tutorial 9 misi lewat aksi nyata. Langkah yang dikerjakan duluan ikut tercatat; selada tidak dihitung sebagai wortel; panen tidak diminta sebelum siap; Rumah Pekerja dicek dari state; ada rekomendasi setelah selesai |
| 35 | Tutorial: progres tersimpan & dilanjutkan setelah load, skip, replay mulai dari awal; save lama level ≥ 3 tidak dipaksa tutorial |

Semua file `.js` juga diperiksa sintaksnya dengan `node --check`.

## 2. Pengujian browser (Chromium headless, WebGL via SwiftShader)

Dijalankan dengan Playwright terhadap server lokal. Interaksi memakai klik mouse dan ketukan layar sentuh sungguhan, bukan pemanggilan fungsi langsung, kecuali percepatan waktu dan penyiapan skenario mid-game.

| Skenario | Hasil |
|---|---|
| Menu utama dengan dunia 3D di latar | ✓ tampil |
| Permainan baru → tutorial → HUD | ✓ |
| Tanam 2 lahan lewat alat Tanam + klik di dunia | ✓ 2 lahan tertanam |
| Panen lewat alat Panen (tombol H) + klik | ✓ 8 Selada masuk gudang |
| Jual lewat panel Pasar | ✓ saldo bertambah |
| Bangun lahan lewat menu Bangun (preview + klik) | ✓ |
| Seret untuk membangun 5 jalan | ✓ |
| Pilih objek → inspektor tampil | ✓ |
| Membuka 9 panel (Gudang, Pasar, Pekerja, Produksi, Riset, Kontrak, Wilayah, Efisiensi, Misi) | ✓ semua terisi |
| Esc → menu jeda → Simpan → kembali ke menu → Lanjutkan | ✓ saldo & lahan sama |
| Skenario mid-game (pabrik, 4 pekerja, truk, mesin, irigasi) berjalan 3× selama ±45 dtk waktu game | ✓ pekerja berjalan & bekerja, asap pabrik, ikon masalah "tanpa operator" muncul dengan benar |
| Ponsel landscape 844×390 & potret 390×844 (emulasi sentuh) | ✓ tata letak responsif, menanam dengan ketukan berhasil |
| Farm Manager: WASD berjalan, Shift berlari, klik kanan berjalan ke tile, F menanam, tombol Aksi menyiram, klik karakter membuka panel Manajer | ✓ |
| Tampilan karakter: 6 pekerja dengan pose menanam, menyiram, memanen, membawa peti, memperbaiki mesin, bekerja di pabrik + Manajer | ✓ diperiksa lewat tangkapan layar |
| Bar Manajer (Manajer/Ikuti/Aksi) di desktop, ponsel landscape & potret | ✓ |
| Desa: kios, pedagang, pembeli, rumah 4 gaya, taman, dealer, lampu jalan | ✓ diperiksa lewat tangkapan layar |
| Malam hari: langit gelap, jendela & lampu jalan menyala | ✓ |
| Alur pasar lewat UI: F di gudang → Muat Maks → "Pergi ke Pasar Desa" → F di kios → isi jumlah 12 → Jual (tas 20→8, uang +274) | ✓ |
| Dialog warga: F di dekat warga bertanda ❗ → Serahkan → hadiah | ✓ |
| Beli 3 kendaraan lewat menu, naik dengan F, menyetir WASD, turun dengan G, Truk Antar dengan sopir | ✓ |
| Mini-map besar (M), label lokasi Manajer | ✓ |
| Joystick HP landscape (844×390, sentuh multi-jari lewat CDP): jalan pelan, berlari saat didorong penuh, berhenti saat dilepas, kamera bisa digeser jari kedua bersamaan, cubit zoom | ✓ |
| HP potret (390×844): joystick, tombol Aksi, panel Desa | ✓ |
| Migrasi save v2 di browser → Lanjutkan → tersimpan sebagai v3 | ✓ |
| Regresi: tanam/panen dengan alat, jual ke pengepul, seret jalan, 11 panel, pengaturan, simpan → menu → Lanjutkan | ✓ |
| Tutorial lengkap di desktop dengan klik & tombol sungguhan: Misi 01 (WASD, seret kamera, roda mouse) sampai Misi 09 (tugas pekerja, pekerja bekerja sendiri) → panel berubah menjadi rekomendasi | ✓ |
| Cincin highlight pada tombol Bangun / Selesai, penanda ▼ "Kamu" / lahan, banner misi, popup hasil panen (+5 Wortel) | ✓ diperiksa lewat tangkapan layar |
| Model 3D di lahan sesuai benih yang dipilih (wortel) | ✓ |
| Pengaturan → Ulangi tutorial, simpan → menu → Lanjutkan (progres tutorial dipertahankan), Lewati tutorial | ✓ |
| HP landscape & potret: cincin di joystick, daftar bisa dibuka/tutup, joystick menyelesaikan langkah gerak, geser + cubit kamera, tombol Putar/Selesai saat membangun (joystick disembunyikan), panel bisa diciutkan | ✓ |
| Petunjuk otomatis setelah 40 detik diam | ✓ |
| Revisi gameplay (desktop 1366×768, HP potret 390×844, HP landscape 844×390): lewati tutorial → panel misi ringkas → **Cara?** membuka langkah bernomor + 📍 lokasi + hadiah + misi berikutnya → cincin halus di tombol Bangun | ✓ |
| Kartu panduan fitur (Riset, Bangun/Irigasi, Pekerja) muncul saat panel pertama dibuka, hilang setelah **Mengerti**, tampil lagi lewat **?**, status tersimpan setelah reload | ✓ |
| Panel Riset tanpa Kantor Riset: pesan "Capai level 3 … Bangun → Infrastruktur → Kantor Riset (F$ 900)" + tombol Buka menu Bangun | ✓ |
| Misi selesai → banner + saran langkah berikutnya (misi baru beserta langkah & lokasinya) | ✓ |
| Irigasi: bangun Menara Air + Sprinkler → inspector "💧 Aktif", tombol Matikan → sprinkler mati | ✓ |
| Panel Pekerja terkunci menjelaskan syarat level 4 + Rumah Pekerja; Laporan Efisiensi menampilkan biaya tetap per menit | ✓ |
| Simpan → reload → Lanjutkan: indeks misi & status panduan fitur tetap | ✓ |
| Redesign UI minimalis: pemeriksaan otomatis tumpang-tindih & keluar layar untuk topbar, navigasi, kartu misi, mini-map, kontrol Manajer, joystick, tombol Panen kontekstual, panel, kartu objek, lembar Lainnya, bar bangun, petunjuk; di 1366×768, 390×844, 360×740, 844×390, 1024×1366 (tablet sentuh), 1280×800 (tablet sentuh) pada keadaan: HUD, lembar Lainnya, panel, lahan siap panen, kartu objek, mode bangun, Cara? terbuka | ✓ tidak ada tumpang-tindih / keluar layar |
| Semua menu dibuka lewat navigasi baru di HP (Bangun, Tanam, Gudang + 14 item Lainnya termasuk Pengaturan & Menu game); lembar Lainnya tertutup setelah memilih | ✓ |
| Tutorial: langkah "Buka Pasar" → cincin di ☷ Lainnya → setelah dibuka cincin pindah ke Pasar → langkah selesai | ✓ desktop & HP |
| Regresi setelah redesign: panduan misi, Cara?, onboarding fitur, misi selesai + saran, irigasi, save/reload; joystick (jalan, lari, lepas), geser kamera dua jari, cubit zoom, tombol Aksi | ✓ |
| Error/peringatan konsol selama skenario di atas | Tidak ada |

## 3. Belum diuji (keterbatasan lingkungan)

- Performa (FPS) pada GPU fisik. Rendering diuji hanya dengan renderer perangkat lunak SwiftShader, yang lambat (±17 FPS pada kualitas rendah, jauh lebih rendah pada kualitas tinggi); karena itu kecepatan berjalan Manajer di browser headless tampak lebih lambat dari seharusnya. Logika gerak sendiri diverifikasi di pengujian Node.js.
- Perangkat layar sentuh fisik. Hanya diuji dengan emulasi sentuh Chromium.
- Suara yang benar-benar terdengar. Browser headless tidak memiliki keluaran audio; kode audio dijalankan tanpa error.
- Safari/iOS dan Firefox.
- Balancing jangka panjang diuji dengan bot simulasi (`node tests/balance-sim.mjs`) selama 90 menit waktu game, belum dengan pemain sungguhan. Hasil bot "wajar": level 2 di menit ke-7, Kantor Riset menit ke-19, riset pertama selesai menit ke-21, Rumah Pekerja menit ke-68.
