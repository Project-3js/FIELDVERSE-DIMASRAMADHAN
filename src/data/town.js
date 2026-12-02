// Tata letak Desa Fieldverse (area pasar, pemukiman, taman) di sebelah timur pertanian.
// Semua koordinat dalam tile dunia (x 36..63, z 0..35). Persegi: [x0, z0, x1, z1] inklusif.
import { TOWN_X0, WORLD_W, WORLD_H, VILLAGE_ROAD_Z } from '../core/constants.js';

export const T = { GRASS: 0, ROAD: 1, PATH: 2, PARK: 3, BLOCK: 9 };

// Jalan
export const ROADS = [
  [TOWN_X0, VILLAGE_ROAD_Z, WORLD_W - 1, VILLAGE_ROAD_Z + 1], // jalan utama (lanjutan jalan desa)
  [50, 2, 51, 33],                                          // jalan lintang utara–selatan
  [37, 24, 62, 24],                                         // jalan pemukiman
];

// Area pejalan kaki (paving pasar, halaman, jalan setapak)
export const PATHS = [
  [37, 8, 49, 14],   // plaza pasar: area pembeli & lorong pedagang
  [45, 7, 49, 8],    // area bongkar muat di depan dermaga
  [37, 17, 42, 17],  // halaman dealer
  [60, 26, 62, 31],  // taman kecil pemukiman (lantai)
];

export const PARKS = [[53, 4, 62, 12]]; // Taman Desa

// Bangunan desa (memblokir jalan). kind menentukan model 3D.
export const TOWN_BUILDINGS = [
  { id: 'market_hall', kind: 'market_hall', name: 'Gedung Pasar Desa', rect: [39, 3, 44, 7], door: [41.5, 8.5] },
  { id: 'dock', kind: 'dock', name: 'Dermaga Bongkar Muat', rect: [45, 3, 48, 6], door: [47, 7.6] },
  { id: 'dealer', kind: 'dealer', name: 'Dealer Kendaraan', rect: [37, 18, 41, 21], door: [39.5, 17.5] },
  { id: 'fountain', kind: 'fountain', name: 'Air Mancur', rect: [57, 7, 58, 8] },
  // Rumah warga: baris utara jalan pemukiman (pintu menghadap selatan) & baris selatan (pintu menghadap utara)
  { id: 'h1', kind: 'house', style: 0, rect: [43, 19, 45, 22], door: [44.5, 23.5], face: 0 },
  { id: 'h2', kind: 'house', style: 1, rect: [46, 19, 48, 22], door: [47.5, 23.5], face: 0 },
  { id: 'h3', kind: 'house', style: 2, rect: [53, 19, 55, 22], door: [54.5, 23.5], face: 0 },
  { id: 'h4', kind: 'house', style: 3, rect: [57, 19, 59, 22], door: [58.5, 23.5], face: 0 },
  { id: 'h5', kind: 'house', style: 1, rect: [60, 18, 62, 21], door: [61.5, 22.5], face: 0 },
  { id: 'h6', kind: 'house', style: 2, rect: [38, 26, 40, 29], door: [39.5, 25.5], face: 2 },
  { id: 'h7', kind: 'house', style: 3, rect: [42, 26, 44, 29], door: [43.5, 25.5], face: 2 },
  { id: 'h8', kind: 'house', style: 0, rect: [46, 26, 48, 29], door: [47.5, 25.5], face: 2 },
  { id: 'h9', kind: 'house', style: 1, rect: [53, 26, 55, 29], door: [54.5, 25.5], face: 2 },
  { id: 'h10', kind: 'house', style: 2, rect: [56, 26, 58, 29], door: [57.5, 25.5], face: 2 },
];

// Kios pasar. category: barang yang dibeli kios ini. Pedagang berdiri di belakang meja (z=9).
export const STALLS = [
  { id: 'kios_sayur', name: 'Kios Sayur Bu Ratna', merchant: 'Bu Ratna', items: ['lettuce', 'carrot', 'tomato', 'corn'], color: '#4f9a3e', rect: [37, 10, 38, 10], front: [38, 11.6] },
  { id: 'kios_biji', name: 'Kios Biji-bijian Pak Darto', merchant: 'Pak Darto', items: ['rice', 'wheat', 'flour', 'rice_pack'], color: '#d9a521', rect: [40, 10, 41, 10], front: [41, 11.6] },
  { id: 'kios_buah', name: 'Kios Buah Mbak Lia', merchant: 'Mbak Lia', items: ['strawberry', 'jam'], color: '#d9483b', rect: [43, 10, 44, 10], front: [44, 11.6] },
  { id: 'kios_olahan', name: 'Kios Olahan Koh Hendra', merchant: 'Koh Hendra', items: ['bread', 'tomato_sauce', 'milk', 'cheese', 'corn_chips', 'salad_box'], color: '#3b7fae', rect: [46, 10, 47, 10], front: [47, 11.6] },
  { id: 'grosir', name: 'Grosir Pasar Desa (24 jam)', merchant: 'Pak Bowo', items: '*', color: '#7a6ab0', rect: null, front: [41.5, 8.6], hall: true },
];
export const MARKET_HOURS = [6, 19];

// Titik penting untuk NPC & navigasi
export const SPOTS = {
  marketBuyer: STALLS.filter((s) => !s.hall).map((s) => [s.front[0], s.front[1] + 0.6]),
  marketMerchant: STALLS.filter((s) => !s.hall).map((s) => [s.rect[0] + 1, 9.4]),
  hallMerchant: [41.5, 8.4],
  dock: [47.5, 7.5],
  parkBench: [[54.5, 5.5], [60.5, 5.5], [54.5, 11.5], [60.5, 11.5]],
  parkGather: [[56, 6], [59.5, 7.5], [56, 9.6], [59.5, 10], [55, 8], [61, 8.5]],
  smallPark: [[61, 27], [61, 29.5], [60.5, 31]],
  work: [[36.5, 15.5], [50.5, 33.5], [62.5, 16.5], [50.5, 2.5]], // ujung jalan: menuju ladang/kota sebelah
  farmGate: [36.5, 15.5],
};

export const LAMPS = (() => {
  const out = [];
  for (let x = 38; x < WORLD_W; x += 4) { out.push([x + 0.5, 14.3]); out.push([x + 2.5, 17.7]); }
  for (let z = 4; z < 33; z += 5) out.push([52.3, z + 0.5]);
  for (let x = 39; x < 62; x += 6) out.push([x + 0.5, 23.3]);
  for (let x = 25; x < 36; x += 5) out.push([x + 0.5, 14.15]); // jalan desa di area pertanian
  return out.filter(([x, z]) => !(x > 49 && x < 52.5 && z > 14 && z < 18));
})();

// Area berlabel (mini-map & label lokasi)
export const ZONES = [
  { id: 'market', name: 'Pasar Desa', rect: [37, 2, 49, 14], color: '#e8a23a' },
  { id: 'park', name: 'Taman Desa', rect: [53, 4, 62, 12], color: '#7fbf55' },
  { id: 'residential', name: 'Pemukiman Warga', rect: [37, 18, 62, 33], color: '#c98b6a' },
  { id: 'mainstreet', name: 'Jalan Utama Desa', rect: [36, 15, 63, 16], color: '#a8987c' },
];

// Membangun peta tile desa
export function buildTownTiles() {
  const tiles = new Uint8Array(WORLD_W * WORLD_H);
  const fill = (r, v) => { for (let z = r[1]; z <= r[3]; z++) for (let x = r[0]; x <= r[2]; x++) if (x >= TOWN_X0 && x < WORLD_W && z >= 0 && z < WORLD_H) tiles[z * WORLD_W + x] = v; };
  PARKS.forEach((r) => fill(r, T.PARK));
  PATHS.forEach((r) => fill(r, T.PATH));
  ROADS.forEach((r) => fill(r, T.ROAD));
  for (const b of TOWN_BUILDINGS) {
    fill(b.rect, T.BLOCK);
    if (b.kind === 'house') { const dx = Math.floor(b.door[0]); for (let z = Math.min(b.door[1], 24); z <= Math.max(b.door[1], 24); z++) fill([dx, Math.floor(z), dx, Math.floor(z)], T.PATH); }
  }
  for (const s of STALLS) if (s.rect) fill(s.rect, T.BLOCK);
  return tiles;
}
