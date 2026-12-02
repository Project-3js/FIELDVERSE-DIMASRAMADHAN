// Kendaraan yang bisa dibeli. speedRoad/speedOff: tile per detik. cap: kapasitas muatan (unit).
export const VEHICLES = {
  pickup: {
    name: 'Truk Pikap Kecil', cost: 2400, level: 5, cap: 60, speedRoad: 6.5, speedOff: 3.4, mode: 'vehicle', drivable: true, max: 2,
    desc: 'Dikendarai Manajer. Muat 60 unit hasil panen dari gudang dan bawa ke Pasar Desa. Tidak bisa masuk lahan tanam.',
  },
  tractor: {
    name: 'Traktor', cost: 3400, level: 6, cap: 40, speedRoad: 3.8, speedOff: 3.0, mode: 'tractor', drivable: true, farmwork: true, max: 2,
    desc: 'Dikendarai Manajer di atas lahan: otomatis memanen (+10%) lahan yang siap dan menanam lahan kosong sesuai rencana. Muatan 40.',
  },
  delivery: {
    name: 'Truk Antar', cost: 5200, level: 7, research: 'logistics', cap: 80, speedRoad: 5.2, speedOff: 3.0, mode: 'vehicle', drivable: false, max: 3,
    desc: 'Otomatis: dikemudikan pekerja bertugas Sopir. Mengambil barang dari gudang sesuai aturan kirim, menjualnya di dermaga Pasar Desa (95%), lalu kembali.',
  },
};
