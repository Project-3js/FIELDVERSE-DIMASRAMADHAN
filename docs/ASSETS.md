# Aset & Originalitas

Semua aset FIELDVERSE dibuat khusus untuk project ini. Tidak ada file model, tekstur, atau audio dari pihak ketiga.

| Aset | Cara dibuat | Lokasi |
|---|---|---|
| Model tanaman (7 jenis × 4 tahap) | Geometri primitif Three.js digabung prosedural | `src/render/ModelFactory.js` |
| Karakter manusia (Farm Manager & pekerja): rig bersendi, 5 bentuk tubuh, 5 seragam, 5 jenis topi, alat kerja | Primitif Three.js, animasi prosedural | `src/render/CharacterRig.js`, `src/data/characters.js` |
| Desa: gedung pasar (pendopo), 4 kios berkanopi, dermaga bongkar muat, dealer, 4 gaya rumah warga, air mancur, bangku, lampu jalan | Primitif Three.js digabung | `src/render/TownModels.js`, `src/render/TownView.js` |
| Kendaraan: Truk Pikap, Traktor, Truk Antar | Primitif Three.js | `src/render/TownModels.js` |
| Warga NPC: kaos, kemeja, gamis, celemek pedagang, kerudung, peci, topi | Variasi CharacterRig | `src/data/characters.js` |
| Mini-map | Canvas 2D saat runtime | `src/ui/Minimap.js` |
| Bangunan, pabrik, mesin, truk, pohon | Geometri primitif Three.js, palet warna sendiri | `src/render/ModelFactory.js` |
| Tekstur alur tanah, sabuk konveyor, ikon status, papan "Dijual" | Canvas 2D saat runtime | `ModelFactory.js`, `WorldView.js` |
| Musik ambient & efek suara | Sintesis Web Audio API saat runtime | `src/audio/AudioManager.js` |
| Logo FIELDVERSE | Tipografi CSS (pola alur ladang) | `src/styles/main.css` |
| Favicon | SVG original | `public/assets/icons/favicon.svg` |
| Ikon UI | Emoji sistem (dirender oleh font perangkat) | `index.html`, `src/ui/` |

Catatan:
- Ikon UI memakai emoji bawaan sistem operasi, sehingga tampilannya bisa sedikit berbeda antar perangkat. Ini bukan placeholder: emoji dipilih agar game tetap ringan dan bisa dimainkan offline tanpa file ikon tambahan.
- Folder `public/assets/models`, `textures`, dan `audio` sengaja kosong (disediakan bila kelak ingin menambah aset berbasis file).
- Library pihak ketiga: Three.js r160 (lisensi MIT, `src/vendor/THREE_LICENSE.txt`).
- Tidak ada tema perkebunan kelapa sawit, dan tidak ada aset atau identitas dari game lain.
