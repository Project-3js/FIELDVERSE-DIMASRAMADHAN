// Definisi tanaman. growMin = waktu tumbuh (menit, waktu game) sesuai dokumen desain.
// yield = jumlah unit per lahan (2x2) pada kualitas 1 bintang.
export const CROPS = {
  lettuce:    { id: 'lettuce',    name: 'Selada',    growMin: 5,  seedPrice: 5,  yield: 4,  xp: 4,  unlock: null,            note: 'Cepat panen, cocok untuk awal.' },
  carrot:     { id: 'carrot',     name: 'Wortel',    growMin: 10, seedPrice: 8,  yield: 5,  xp: 6,  unlock: null,            note: 'Bahan Kotak Salad & kompos.' },
  corn:       { id: 'corn',       name: 'Jagung',    growMin: 20, seedPrice: 14, yield: 10, xp: 10, unlock: 'cereals',       note: 'Pakan sapi & bahan keripik.' },
  tomato:     { id: 'tomato',     name: 'Tomat',     growMin: 25, seedPrice: 18, yield: 8,  xp: 12, unlock: 'horticulture',  note: 'Diolah menjadi saus tomat.' },
  rice:       { id: 'rice',       name: 'Padi',      growMin: 30, seedPrice: 20, yield: 12, xp: 14, unlock: 'paddy',         note: 'Butuh irigasi; tanpa air tumbuh 50% lebih lambat.', needsWater: true },
  wheat:      { id: 'wheat',      name: 'Gandum',    growMin: 35, seedPrice: 16, yield: 16, xp: 16, unlock: 'cereals',       note: 'Digiling menjadi tepung.' },
  strawberry: { id: 'strawberry', name: 'Stroberi',  growMin: 40, seedPrice: 30, yield: 9,  xp: 20, unlock: 'berries',       note: 'Butuh pupuk; tanpa pupuk hasil hanya 60%.', needsFertilizer: true },
};
export const CROP_LIST = Object.keys(CROPS);
export const STAGE_NAMES = ['Benih', 'Tunas', 'Tumbuh', 'Siap Panen'];
