# Catatan Desain & Keterbatasan yang Diketahui

## Arsitektur
- Logika (`src/game`, `src/systems`) murni JavaScript tanpa Three.js, dapat diuji di Node.js.
- Render (`src/render`) membaca state logika setiap frame. UI berkomunikasi lewat API aksi `Game` dan `EventBus`.
- Simulasi dipecah ke langkah maksimal 250 ms agar stabil pada kecepatan 3×.
- Pertumbuhan tanaman disimpan sebagai progres (ms), sehingga kecepatan game dan progres offline konsisten.

## Karakter
- `ManagerSystem` (logika) dan `CharacterRig` (render) terpisah. Manajer bergerak dengan waktu nyata (tidak dipercepat 2×/3×), aksi interaksinya memakai durasi tetap.
- Animasi dipilih dari state logika: pekerja `move` → walk/run (run di jalan)/carry; `work` → sesuai jenis pekerjaan; `operate` → factory.
- Tampilan pekerja dibangkitkan deterministik dari seed (`makeLook`) dan disimpan di save. Seragam mengikuti tugas, sehingga model dibangun ulang saat tugas berubah.

## Tutorial
- `data/tutorial.js` berisi misi & langkah. `TutorialSystem` (logika, teruji di Node) menghitung counter dari event game (`built`, `planted`, `watered`, `harvested`, `sold`) dan flag dari aksi UI/kamera/input (`notify`). `TutorialUI` merender panel, highlight, popup, dan banner.
- Counter dihitung sejak tutorial dimulai/diulang, sehingga *Ulangi tutorial* meminta aksi baru. Langkah berbasis kondisi (Rumah Pekerja, pekerja) dicek dari state nyata.
- Hanya misi aktif yang dievaluasi, sehingga misi tidak meloncat. Langkah dalam misi boleh selesai dalam urutan apa pun.

## Dunia luas
- `WorldMap` menyatukan grid pertanian 36×36 (dinamis, bisa dibangun) dengan desa x 36–63 (tile statis dari `data/town.js`) menjadi peta navigasi 64×36. A* yang sama dipakai Manajer, warga, dan kendaraan dengan mode biaya berbeda: `walk`, `vehicle` (utamakan jalan; lahan & taman tertutup), `tractor` (boleh di lahan).
- Jalan desa (z=15, x 22–35) adalah entitas `road` dengan `public: true`: tetap bisa dilalui walau wilayahnya belum dibeli, dan tidak bisa dihapus atau dipindah.

## Pasar, warga, kendaraan
- Penjualan di kios mengambil barang dari wadah fisik (tas Manajer, bak kendaraan yang sedang dikendarai, atau kendaraan pemain yang diparkir dalam 4 tile).
- Harga per unit dihitung ulang tiap unit (permintaan turun 0,25% per unit, batas bawah 70%), sehingga menjual sekaligus dalam jumlah besar sedikit lebih murah. Permintaan pulih perlahan.
- Jadwal warga dipilih dari fase jam (pagi/siang/sore/malam) dengan peluang per peran. Warga di dalam rumah tidak dirender. Pencarian jalur NPC dibatasi 4 per tick.
- Truk Antar hanya mulai perjalanan bila ada sopir. Perjalanan yang sudah dimulai tetap selesai walau sopir dipindah tugas.

## Performa
- Geometri bangunan, rumah, kios, kendaraan, dan karakter digabung (vertex color), sehingga satu objek = satu draw call.
- Pohon, lampu jalan, genangan cahaya, dan batu memakai `InstancedMesh`. Partikel efek memakai object pool.
- Warga di luar layar atau di dalam rumah tidak dirender dan tidak dianimasikan. Saat kamera diperkecil jauh, warga memakai LOD satu mesh statis. Bayangan warga hanya aktif pada kualitas tinggi & zoom dekat.
- Satu material bersama untuk semua jendela/lampu, sehingga perubahan siang–malam hanya mengubah satu warna.
- Pengaturan *Jumlah warga* (12/22/30) untuk perangkat lemah.

## Logistik (aturan permainan)
- Bahan baku pabrik diambil dari gudang bila pabrik terhubung jalan/konveyor ke gudang. Waktu ambil = panjang jalur × 0,25 dtk.
- Hasil pabrik & pemanen otomatis menumpuk di buffer (20 / 40) dan harus diangkut oleh pekerja Angkut, truk, atau konveyor yang tersambung langsung ke gudang (instan).
- Barang tidak pernah dihapus diam-diam. Bila gudang penuh, pengangkut menunggu dan produksi berhenti dengan peringatan.

## Offline progression
- Dihitung dari `savedAt` (timestamp perangkat). Jam yang dimundurkan lebih dari 1 menit dianggap tidak valid (0 progres + peringatan). Batas maksimal 72 jam.
- Karena memakai jam perangkat, pemain dapat memajukan jam untuk mempercepat progres. Ini keterbatasan umum game offline tanpa server waktu.
- Saat offline yang disimulasikan: tanaman, mesin otomatis, pabrik dengan Produksi Otomatis, konveyor, truk (diringkas), dan riset. Pekerja beristirahat tanpa gaji; kontrak & pasar dibekukan.

## Keterbatasan yang diketahui
- Pathfinding pekerja & Manajer tidak menghindari karakter lain; karakter bisa saling menembus.
- Animasi bersifat prosedural (rotasi sendi), bukan animasi skeletal/mocap; lengan dan kaki tidak memiliki siku/lutut.
- Manajer tidak memiliki kontrol gerak dengan joystick layar sentuh; di perangkat sentuh, Manajer digerakkan dengan ketuk ganda.
- Kualitas panen meningkatkan jumlah hasil, bukan menjadi barang terpisah per kualitas.
- Save tersimpan per browser + alamat (origin). Gunakan Ekspor/Impor untuk memindahkan.
- Belum ada fitur undo.
- Kendaraan dan karakter tidak saling bertabrakan (bisa saling menembus).
- Warga tidak berjalan ke area pertanian pemain (aktivitas mereka di desa dan jalan desa).
- Kendaraan tidak diuji dengan kontrol sentuh fisik; di HP kendaraan dikemudikan dengan joystick yang sama.
- Bila save lama punya bangunan di jalur jalan desa (z=15, x 22–35, wilayah timur sudah dibeli), tile tersebut dilewati dan jalur ke desa bisa terputus; pindahkan bangunannya.
- Balancing (harga, waktu, biaya) adalah nilai awal dan dapat disetel di `src/data/*.js`.

## Revisi gameplay: panduan kontekstual & ekonomi
- **Data misi** (`src/data/goals.js`): 24 misi dalam 4 fase. Setiap misi punya `why`, `check(g)` (progres nyata), dan `guide(g)` yang menghasilkan langkah `{text, where, done, req, tip, ui, world}` dari kondisi game saat itu. Helper `L.building()` otomatis menyisipkan syarat level → riset → uang → bangun, sehingga misi tidak pernah meminta fitur yang masih terkunci tanpa menyebut cara membukanya (diperiksa oleh tes).
- **UI panduan** (`src/ui/TutorialUI.js`): satu panel ringkas untuk tutorial dan misi; langkah lengkap hanya muncul lewat **Cara?**. Highlight misi memakai cincin "soft"; penanda dunia hanya saat panel dibuka atau setelah 💡. Petunjuk otomatis misi lanjutan muncul setelah 100 detik diam.
- **Onboarding fitur** (`src/data/onboarding.js`): kartu per panel/kategori, disimpan di `state.onboarding`, satu kartu ditampilkan sekaligus.
- **Ekonomi:** modal F$ 500, biaya lahan progresif, perawatan per menit (`upkeepOf`, `VEHICLE_UPKEEP`), riset ×1,6 biaya & ×1,5 waktu, kurva XP 150·level^1,6. Pekerja terbuka di level 4, spesialisasi dikunci oleh kondisi (`WorkerSystem.taskUnlock`).
- **Save lama:** `missionsV` menandai skema misi baru; save lama disinkronkan diam-diam (misi yang sudah terpenuhi dilewati tanpa hadiah massal).

## Redesign UI minimalis (tampilan saja)
- Perubahan hanya pada `index.html` (susunan HUD & navigasi), `src/styles/main.css` (ditulis ulang: tema terang, variabel tata letak per ukuran layar), dan lapisan presentasi `UIManager` (`setMore`, `syncNav`, `renderContext`, atribut `data-kind` pada petunjuk) serta pemilihan elemen highlight di `TutorialUI` (elemen di lembar tertutup → tombol Lainnya).
- Tidak ada perubahan pada sistem gameplay, ekonomi, misi, tutorial (urutan & syarat), kontrol, atau save. Teks lokasi pada panduan disesuaikan ("menu bawah", "☷ Lainnya") agar sesuai tata letak baru.
- Semua tombol lama tetap ada dengan `data-act` yang sama; beberapa dipindah ke lembar Lainnya. Statistik Pekerja & Tahap disembunyikan dari baris atas lewat CSS (elemen tetap ada karena diperbarui oleh JS).
- Tidak ada sistem cuaca di game; baris atas menampilkan ikon fase hari (pagi/siang/sore/malam) bersama jam.
