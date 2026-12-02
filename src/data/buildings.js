// Definisi objek yang dapat dibangun. w/h = ukuran grid saat rotasi 0.
// unlock: id riset yang dibutuhkan (null = tersedia sejak awal). level: level minimum.
export const CATEGORIES = [
  { id: 'farm', name: 'Pertanian' },
  { id: 'infra', name: 'Infrastruktur' },
  { id: 'storage', name: 'Gudang' },
  { id: 'water', name: 'Irigasi' },
  { id: 'machine', name: 'Mesin' },
  { id: 'production', name: 'Pabrik' },
  { id: 'decor', name: 'Dekorasi' },
];

export const BUILDINGS = {
  field:        { name: 'Lahan Tanam',        cat: 'farm',  w: 2, h: 2, cost: 60,   level: 1, desc: 'Petak tanah 2x2 untuk menanam satu jenis tanaman. Harga naik F$ 15 untuk setiap lahan setelah lahan ke-4 (maks. F$ 300).' },
  road:         { name: 'Jalan',              cat: 'infra', w: 1, h: 1, cost: 5,    level: 1, desc: 'Pekerja berjalan 2x lebih cepat. Menghubungkan pabrik & mesin ke gudang.', paint: true },
  conveyor:     { name: 'Konveyor',           cat: 'infra', w: 1, h: 1, cost: 40,   level: 1, upkeep: 0.2, unlock: 'conveyor', desc: 'Seperti jalan, dan memindahkan hasil pabrik/mesin ke gudang secara instan bila jalurnya terhubung.', paint: true },
  warehouse:    { name: 'Gudang',             cat: 'storage', w: 3, h: 2, cost: 500, level: 1, capacity: 120, desc: 'Menyimpan hasil panen & produk. Kapasitas 120. Bangun lebih dari satu untuk menambah kapasitas.' },
  silo:         { name: 'Silo Modern',        cat: 'storage', w: 2, h: 2, cost: 2200, level: 6, upkeep: 1, unlock: 'silo', capacity: 300, desc: 'Penyimpanan besar. Kapasitas 300.' },
  worker_house: { name: 'Rumah Pekerja',      cat: 'infra', w: 2, h: 2, cost: 600,  level: 4, upkeep: 1, housing: 3, desc: 'Tempat tinggal 3 pekerja. Dekorasi di sekitarnya menambah efisiensi.' },
  research_lab: { name: 'Kantor Riset',       cat: 'infra', w: 2, h: 2, cost: 900,  level: 3, upkeep: 2, desc: 'Wajib untuk menjalankan riset teknologi.' },
  garage:       { name: 'Garasi Truk',        cat: 'infra', w: 2, h: 2, cost: 1600,  level: 1, upkeep: 2, unlock: 'logistics', trucks: 2, desc: '2 truk yang mengangkut hasil dari pabrik & mesin ke gudang lewat jalan.' },
  water_tower:  { name: 'Menara Air',         cat: 'water', w: 2, h: 2, cost: 650,  level: 3, upkeep: 1, radius: 7, desc: 'Sumber air untuk sprinkler dalam radius 7.' },
  sprinkler:    { name: 'Sprinkler',          cat: 'water', w: 1, h: 1, cost: 90,   level: 3, upkeep: 0.3, radius: 2, desc: 'Menyirami lahan dalam radius 2: tumbuh +30%, kualitas naik. Harus dalam radius 7 dari Menara Air. Pilih sprinkler untuk menyalakan/mematikan.' },
  auto_planter: { name: 'Penanam Otomatis',   cat: 'machine', w: 1, h: 1, cost: 1400, level: 1, upkeep: 1.5, unlock: 'auto_planter', radius: 3, desc: 'Menanam ulang lahan kosong dalam radius 3 memakai bibit di lumbung. Bisa dinyalakan/dimatikan dari panel mesin.' },
  auto_harvester:{ name: 'Pemanen Otomatis',  cat: 'machine', w: 1, h: 1, cost: 2000, level: 1, upkeep: 2, unlock: 'auto_harvester', radius: 3, desc: 'Memanen lahan siap panen dalam radius 3 ke buffer mesin.' },
  composter:    { name: 'Pengompos',          cat: 'production', w: 2, h: 2, cost: 700, level: 1, upkeep: 1, unlock: 'fertilizer_tech', recipe: { in: { lettuce: 1, carrot: 1 }, out: { fertilizer: 3 }, time: 30, cost: 700 } },
  mill:         { name: 'Penggilingan',       cat: 'production', w: 2, h: 2, cost: 1200, level: 1, upkeep: 1.5, unlock: 'grain_processing', recipe: { in: { wheat: 3 }, out: { flour: 1 }, time: 40, cost: 1200 } },
  bakery:       { name: 'Toko Roti',          cat: 'production', w: 3, h: 2, cost: 2200, level: 1, upkeep: 2.5, unlock: 'bakery', recipe: { in: { flour: 2 }, out: { bread: 1 }, time: 60, cost: 2200 } },
  sauce_kitchen:{ name: 'Dapur Saus',         cat: 'production', w: 2, h: 2, cost: 1400, level: 1, upkeep: 1.5, unlock: 'sauce', recipe: { in: { tomato: 3 }, out: { tomato_sauce: 1 }, time: 45, cost: 1400 } },
  cow_barn:     { name: 'Kandang Sapi',       cat: 'production', w: 3, h: 2, cost: 1800, level: 1, upkeep: 2, unlock: 'dairy', recipe: { in: { corn: 2 }, out: { milk: 1 }, time: 50, cost: 1800 } },
  cheese_factory:{ name: 'Pabrik Keju',       cat: 'production', w: 2, h: 2, cost: 2600, level: 1, upkeep: 3, unlock: 'cheese', recipe: { in: { milk: 3 }, out: { cheese: 1 }, time: 70, cost: 2600 } },
  jam_factory:  { name: 'Pabrik Selai',       cat: 'production', w: 2, h: 2, cost: 2000, level: 1, upkeep: 2, unlock: 'jam', recipe: { in: { strawberry: 3 }, out: { jam: 1 }, time: 60, cost: 2000 } },
  snack_factory:{ name: 'Pabrik Keripik',     cat: 'production', w: 2, h: 2, cost: 1500, level: 1, upkeep: 1.5, unlock: 'snacks', recipe: { in: { corn: 3 }, out: { corn_chips: 1 }, time: 40, cost: 1500 } },
  rice_mill:    { name: 'Penggilingan Padi',  cat: 'production', w: 2, h: 2, cost: 1700, level: 1, upkeep: 1.5, unlock: 'rice_mill', recipe: { in: { rice: 4 }, out: { rice_pack: 1 }, time: 45, cost: 1700 } },
  salad_packer: { name: 'Pengemas Salad',     cat: 'production', w: 2, h: 2, cost: 1400, level: 1, upkeep: 1.5, unlock: 'salad', recipe: { in: { lettuce: 2, carrot: 1, tomato: 1 }, out: { salad_box: 1 }, time: 35, cost: 1400 } },
  tree:         { name: 'Pohon',              cat: 'decor', w: 1, h: 1, cost: 15,   level: 1, decor: true, desc: 'Dekorasi. +1% efisiensi pekerja bila dalam radius 3 dari rumah pekerja (maks +10%).' },
  flower_bed:   { name: 'Taman Bunga',        cat: 'decor', w: 1, h: 1, cost: 10,   level: 1, decor: true, desc: 'Dekorasi. +1% efisiensi pekerja dekat rumah pekerja.' },
  fence:        { name: 'Pagar Kayu',         cat: 'decor', w: 1, h: 1, cost: 4,    level: 1, decor: true, paint: true, desc: 'Pembatas dekoratif.' },
};

export const isProduction = (t) => !!BUILDINGS[t]?.recipe;
export const isStorage = (t) => !!BUILDINGS[t]?.capacity;
export const isMachine = (t) => t === 'auto_planter' || t === 'auto_harvester';
export const isNetwork = (t) => t === 'road' || t === 'conveyor';
export const isWalkable = (t) => t === 'road' || t === 'conveyor' || t === 'field' || t === 'flower_bed';

// Biaya perawatan per menit (waktu game) — bangunan aktif saja
export const upkeepOf = (e) => {
  const d = BUILDINGS[e.type]; if (!d?.upkeep) return 0;
  if (d.recipe && e.active === false) return 0;
  if ((e.type === 'auto_planter' || e.type === 'auto_harvester' || e.type === 'sprinkler') && e.enabled === false) return 0;
  return d.upkeep;
};
