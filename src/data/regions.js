// 9 wilayah (3x3). Wilayah tengah (index 4) adalah lahan awal.
// bonus: pengali kecepatan tumbuh untuk tanaman tertentu.
export const REGIONS = [
  { name: 'Hutan Barat Laut',   cost: 20000, level: 10, corner: true, bonus: { strawberry: 1.2 },          desc: 'Tanah gembur hutan: Stroberi tumbuh +20%.' },
  { name: 'Bukit Utara',        cost: 3200,  level: 5,  bonus: { wheat: 1.15, corn: 1.15 },               desc: 'Lereng cerah: Gandum & Jagung tumbuh +15%.' },
  { name: 'Kebun Timur Laut',   cost: 26000, level: 11, corner: true, bonus: { tomato: 1.2, carrot: 1.2 }, desc: 'Kebun tua: Tomat & Wortel tumbuh +20%.' },
  { name: 'Ladang Barat',       cost: 5500,  level: 6,  bonus: { lettuce: 1.2, carrot: 1.1 },             desc: 'Tanah lempung: Selada +20%, Wortel +10%.' },
  { name: 'Lembah Tengah',      cost: 0,     level: 1,  bonus: {},                                        desc: 'Lahan awal perusahaan.' },
  { name: 'Kawasan Industri Timur', cost: 9000, level: 7, bonus: { corn: 1.1 }, industry: 0.1,            desc: 'Dilintasi jalan desa ke pasar. Pabrik di sini bekerja 10% lebih cepat; Jagung +10%.' },
  { name: 'Delta Barat Daya',   cost: 31000, level: 12, corner: true, bonus: { rice: 1.3 },               desc: 'Delta subur: Padi tumbuh +30%.' },
  { name: 'Tepi Sungai Selatan',cost: 13000, level: 8,  bonus: { rice: 1.2, tomato: 1.1 },                desc: 'Dekat sungai: Padi +20%, Tomat +10%.' },
  { name: 'Dataran Tenggara',   cost: 39000, level: 13, corner: true, bonus: { wheat: 1.25 },             desc: 'Dataran tinggi: Gandum tumbuh +25%.' },
];
