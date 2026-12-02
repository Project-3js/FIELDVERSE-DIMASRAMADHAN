// Semua barang di gudang. category: crop | product | supply
// supply (bibit, pupuk) disimpan di lumbung bibit terpisah dan tidak memakai kapasitas gudang.
export const ITEMS = {
  lettuce:      { name: 'Selada',        icon: '🥬', price: 12,  category: 'crop' },
  carrot:       { name: 'Wortel',        icon: '🥕', price: 22,  category: 'crop' },
  corn:         { name: 'Jagung',        icon: '🌽', price: 24,  category: 'crop' },
  tomato:       { name: 'Tomat',         icon: '🍅', price: 36,  category: 'crop' },
  rice:         { name: 'Padi',          icon: '🌾', price: 30,  category: 'crop' },
  wheat:        { name: 'Gandum',        icon: '🌾', price: 26,  category: 'crop' },
  strawberry:   { name: 'Stroberi',      icon: '🍓', price: 58,  category: 'crop' },
  flour:        { name: 'Tepung',        icon: '🥡', price: 110, category: 'product' },
  bread:        { name: 'Roti',          icon: '🍞', price: 300, category: 'product' },
  tomato_sauce: { name: 'Saus Tomat',    icon: '🥫', price: 160, category: 'product' },
  milk:         { name: 'Susu',          icon: '🥛', price: 80,  category: 'product' },
  cheese:       { name: 'Keju',          icon: '🧀', price: 340, category: 'product' },
  jam:          { name: 'Selai Stroberi',icon: '🫙', price: 250, category: 'product' },
  corn_chips:   { name: 'Keripik Jagung',icon: '🍿', price: 115, category: 'product' },
  rice_pack:    { name: 'Beras Kemasan', icon: '🍚', price: 175, category: 'product' },
  salad_box:    { name: 'Kotak Salad',   icon: '🥗', price: 135, category: 'product' },
  fertilizer:   { name: 'Pupuk',         icon: '🧪', price: 12,  category: 'supply', buyPrice: 15 },
};
export const isStorable = (id) => ITEMS[id] && ITEMS[id].category !== 'supply';
