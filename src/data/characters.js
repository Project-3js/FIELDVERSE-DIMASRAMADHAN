// Data tampilan & progres karakter manusia (original, stylized low poly).
import { makeRng } from '../core/utils.js';

export const SKIN_TONES = ['#f1c9a5', '#e0ac82', '#c68b5f', '#a26a42', '#7d4e2f', '#5c3a24'];
export const HAIR_COLORS = ['#2b1d14', '#4a3020', '#6e4a2a', '#1c1c1c', '#8a6a4a', '#b9b2a8'];
export const PANTS_COLORS = ['#3b4a6b', '#4a4f3a', '#5a4636', '#2f3d4f', '#3e3e44'];

// Bentuk tubuh: skala lebar, tinggi, dan proporsi
export const BUILDS = [
  { id: 'ramping', name: 'Ramping', w: 0.88, h: 1.04, belly: 0 },
  { id: 'sedang', name: 'Sedang', w: 1.0, h: 1.0, belly: 0 },
  { id: 'kekar', name: 'Kekar', w: 1.16, h: 1.02, belly: 0.02 },
  { id: 'pendek', name: 'Pendek', w: 1.04, h: 0.9, belly: 0.03 },
  { id: 'tinggi', name: 'Tinggi', w: 0.95, h: 1.12, belly: 0 },
];

// Pakaian kerja per tugas — warna utama menandai peran sehingga mudah dikenali dari jauh
export const OUTFITS = {
  farm:      { name: 'Overall tani',     style: 'overalls', palette: ['#3f8f4a', '#4f9a3e', '#2f7a46', '#5b8f2e'], hats: ['straw', 'straw', 'bandana'] },
  transport: { name: 'Rompi angkut',     style: 'vest',     palette: ['#e2793a', '#e8902a', '#d9622f'],           hats: ['cap', 'cap', 'none'] },
  factory:   { name: 'Celemek pabrik',   style: 'apron',    palette: ['#3b7fae', '#2f6f9e', '#4a8fc0'],           hats: ['cap', 'none', 'bandana'] },
  mechanic:  { name: 'Baju montir',      style: 'jumpsuit', palette: ['#7a6ab0', '#6a5aa0', '#8676c0'],           hats: ['hardhat'] },
  idle:      { name: 'Pakaian santai',   style: 'tshirt',   palette: ['#9a9a9a', '#a8a29a', '#8f969c'],           hats: ['none'] },
};

export const HAT_COLORS = { straw: '#e9cf7a', cap: '#f4f1e8', bandana: '#d9483b', hardhat: '#f2b33d', none: null, manager: '#1d5f55' };

// Tampilan unik pekerja (deterministik dari seed sehingga save lama tetap konsisten)
export function makeLook(seed) {
  const r = makeRng(seed * 7919 + 13);
  return {
    seed,
    skin: r.pick(SKIN_TONES),
    hair: r.pick(HAIR_COLORS),
    hairStyle: r.pick(['short', 'bun', 'long', 'bald', 'short']),
    pants: r.pick(PANTS_COLORS),
    build: r.int(0, BUILDS.length - 1),
    shade: r.int(0, 3),     // indeks variasi warna pakaian
    hatPick: r.int(0, 2),
  };
}

// Tampilan Farm Manager (karakter pemain) — selalu konsisten
export const MANAGER_LOOK = {
  seed: 1, skin: '#d9a47a', hair: '#2b1d14', hairStyle: 'short', pants: '#2f3d4f', build: 1, shade: 0, hatPick: 0,
  outfit: { style: 'manager', primary: '#1d5f55', secondary: '#f2b33d' }, hat: 'manager',
};

// Resolusi tampilan akhir untuk renderer
export function resolveLook(look, task) {
  if (look.outfit) return { ...look, buildData: BUILDS[look.build] };
  const o = OUTFITS[task] || OUTFITS.farm;
  return {
    ...look,
    buildData: BUILDS[look.build],
    outfit: { style: o.style, primary: o.palette[look.shade % o.palette.length], secondary: '#efe1bf' },
    hat: o.hats[look.hatPick % o.hats.length],
  };
}

// Progres pekerja
export const LEVEL_XP = [0, 0, 12, 35, 75, 140]; // xp kumulatif untuk mencapai level n
export const LEVEL_TITLES = ['', 'Magang', 'Terampil', 'Ahli', 'Senior', 'Master'];
export const levelBonus = (lvl) => (lvl - 1) * 0.06;
export const trainCost = (lvl) => 150 * lvl;

// ---------- Warga desa (NPC) ----------
export const CIVIL_COLORS = ['#c0504d', '#4f81bd', '#9bbb59', '#8064a2', '#f79646', '#2c8c8c', '#d9a521', '#b5523b', '#5a8fd0', '#e07ab0', '#6b8e23', '#7a5534'];
const CIVIL_STYLES = ['tshirt', 'shirt', 'dress', 'shirt', 'tshirt'];
const CIVIL_HATS = ['none', 'none', 'peci', 'hijab', 'cap', 'none', 'hijab'];
HAT_COLORS.peci = '#1f1a17';

// Tampilan warga dibuat deterministik dari seed (tidak perlu disimpan)
export function villagerLook(seed, role, stallColor) {
  const r = makeRng(seed * 104729 + 7);
  const base = makeLook(seed + 500);
  const style = role === 'pedagang' ? 'apron' : role === 'pekerja' || role === 'pengusaha' ? 'shirt' : r.pick(CIVIL_STYLES);
  const primary = role === 'pedagang' ? stallColor : r.pick(CIVIL_COLORS);
  let hat = r.pick(CIVIL_HATS);
  if (style === 'dress' && hat === 'peci') hat = 'hijab';
  return {
    ...base,
    hairStyle: style === 'dress' && base.hairStyle === 'bald' ? 'long' : base.hairStyle,
    outfit: { style, primary, secondary: r.pick(['#efe1bf', '#f4f1e8', '#2f3d4f', '#e8d9b8']) },
    hat, hatColor: hat === 'hijab' ? r.pick(['#3f6f8f', '#8a3f5a', '#4f7a3f', '#c98b3a', '#6a5aa0', '#e8e2d6']) : undefined,
    buildData: BUILDS[base.build],
  };
}
