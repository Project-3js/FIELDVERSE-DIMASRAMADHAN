// Konstanta dunia & simulasi FIELDVERSE
export const GRID = 36;          // ukuran peta (tile)
export const CHUNK = 12;         // ukuran satu wilayah (tile)
export const CHUNKS_PER_SIDE = GRID / CHUNK; // 3x3 wilayah
export const SAVE_VERSION = 3;
export const START_MONEY = 500;
export const WORKER_HIRE_COST = 300;
export const WORKER_WAGE_PER_MIN = 6;   // per menit waktu game
export const HOUSE_CAPACITY = 3;
export const FACTORY_BUFFER_CAP = 20;
export const MACHINE_BUFFER_CAP = 40;
export const TRUCK_CAPACITY = 30;
export const WORKER_CARRY = 12;
export const MAX_OFFLINE_MS = 72 * 3600 * 1000; // batas progres offline: 72 jam
export const REFUND_RATE = 0.5;
export const QUALITY_MULT = [1, 1, 1.15, 1.3]; // index = bintang
// Karakter
export const MANAGER_WALK = 2.4;        // tile/detik
export const MANAGER_RUN = 4.4;
export const MANAGER_CARRY = 20;
export const SUPERVISE_RADIUS = 4;      // pekerja dalam radius ini +15% efisiensi
export const SUPERVISE_BONUS = 0.15;
export const WATER_DURATION = 4 * 60000; // efek siram manual (waktu game)
export const WATER_BONUS = 0.25;
export const WORKER_MAX_LEVEL = 5;
// Dunia luas (pertanian + desa). Pertanian tetap grid 36x36 di x 0..35; desa di x 36..63.
export const WORLD_W = 64;
export const WORLD_H = 36;
export const TOWN_X0 = 36;
export const VILLAGE_ROAD_Z = 15;          // jalan desa publik yang menghubungkan pertanian ke desa
// Pasar
export const REMOTE_SELL_FACTOR = 0.85;    // jual jarak jauh lewat pengepul
export const DELIVERY_SELL_FACTOR = 0.95;  // truk antar otomatis
export const STALL_SPECIAL_BONUS = 0.05;   // kios khusus kategori
export const MARKET_PEAK_BONUS = 0.05;     // pasar ramai (siang)
// Waktu
export const DAY_START_HOUR = 7;
// Ekonomi lahan & progres
export const FIELD_BASE_COST = 60;
export const FIELD_STEP_COST = 15;    // tambahan per lahan setelah lahan ke-4
export const FIELD_MAX_COST = 300;
export const LEVEL_BONUS_PER_LEVEL = 40;
