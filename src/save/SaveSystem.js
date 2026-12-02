import { SAVE_VERSION, MAX_OFFLINE_MS } from '../core/constants.js';
import { hashString } from '../core/utils.js';
import { BUILDINGS } from '../data/buildings.js';
import { ITEMS } from '../data/items.js';

export const SAVE_KEY = 'fieldverse_save_v1';
export const BACKUP_KEY = 'fieldverse_save_v1_backup';
export const SETTINGS_KEY = 'fieldverse_settings_v1';

// Field sementara (diawali _) tidak disimpan
const replacer = (k, v) => (k.startsWith('_') ? undefined : v);

export class SaveSystem {
  constructor(storage = globalThis.localStorage) { this.storage = storage; this.lastError = null; }

  serialize(state, now = Date.now()) {
    const json = JSON.stringify(state, replacer);
    return JSON.stringify({ v: SAVE_VERSION, savedAt: now, checksum: hashString(json), state: JSON.parse(json) });
  }

  save(state, now = Date.now()) {
    try {
      const data = this.serialize(state, now);
      const prev = this.storage.getItem(SAVE_KEY);
      if (prev && this.parse(prev)) this.storage.setItem(BACKUP_KEY, prev); // backup save valid sebelumnya
      this.storage.setItem(SAVE_KEY, data);
      this.lastError = null;
      return true;
    } catch (err) {
      this.lastError = err;
      console.error('[Save] gagal menyimpan:', err);
      return false;
    }
  }

  hasSave() { return !!(this.storage.getItem(SAVE_KEY) || this.storage.getItem(BACKUP_KEY)); }

  parse(raw) {
    try {
      const obj = JSON.parse(raw);
      if (!obj || typeof obj !== 'object' || !obj.state) return null;
      const json = JSON.stringify(obj.state, replacer);
      if (hashString(json) !== obj.checksum) return null;
      if (!validateState(obj.state)) return null;
      return obj;
    } catch { return null; }
  }

  // Mengembalikan { state, savedAt, source: 'main'|'backup' } atau null
  load() {
    const main = this.storage.getItem(SAVE_KEY);
    const p = main && this.parse(main);
    if (p) return { state: sanitize(p.state), savedAt: p.savedAt, source: 'main' };
    const bk = this.storage.getItem(BACKUP_KEY);
    const b = bk && this.parse(bk);
    if (b) { console.warn('[Save] save utama rusak, memakai backup'); return { state: sanitize(b.state), savedAt: b.savedAt, source: 'backup' }; }
    if (main || bk) this.lastError = new Error('Data save rusak dan backup tidak valid');
    return null;
  }

  clear() { this.storage.removeItem(SAVE_KEY); this.storage.removeItem(BACKUP_KEY); }

  exportString() { return this.storage.getItem(SAVE_KEY) || ''; }
  importString(raw) {
    const p = this.parse(raw);
    if (!p) return { ok: false, msg: 'Data save tidak valid atau rusak' };
    this.storage.setItem(SAVE_KEY, raw);
    return { ok: true };
  }

  loadSettings() { try { return JSON.parse(this.storage.getItem(SETTINGS_KEY) || '{}'); } catch { return {}; } }
  saveSettings(s) { try { this.storage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) { console.error(e); } }
}

// Hitung waktu offline secara aman terhadap perubahan jam perangkat
export function computeOffline(savedAt, now = Date.now()) {
  const raw = now - savedAt;
  if (!Number.isFinite(raw)) return { ms: 0, warning: 'Waktu save tidak valid' };
  if (raw < -60000) return { ms: 0, warning: 'Jam perangkat mundur sejak terakhir bermain. Progres offline tidak dihitung.' };
  if (raw < 0) return { ms: 0 };
  if (raw > MAX_OFFLINE_MS) return { ms: MAX_OFFLINE_MS, warning: 'Progres offline dibatasi maksimal 72 jam.' };
  return { ms: raw };
}

export function validateState(s) {
  if (!s || typeof s !== 'object') return false;
  if (!Number.isFinite(s.money) || !Number.isFinite(s.level) || !Number.isFinite(s.xp)) return false;
  if (!s.entities || typeof s.entities !== 'object') return false;
  if (!Array.isArray(s.workers) || !Array.isArray(s.unlockedChunks) || !Array.isArray(s.researched)) return false;
  if (!s.inventory || !s.seeds || !s.contracts || !s.market || !s.stats) return false;
  for (const e of Object.values(s.entities)) {
    if (!BUILDINGS[e.type] || !Number.isInteger(e.x) || !Number.isInteger(e.z)) return false;
  }
  return true;
}

// Perbaiki nilai yang tidak masuk akal (inventaris negatif, dll.)
export function sanitize(s) {
  for (const [id, n] of Object.entries(s.inventory)) if (!ITEMS[id] || !Number.isFinite(n) || n < 0) s.inventory[id] = Math.max(0, Number.isFinite(n) ? Math.floor(n) : 0);
  for (const [id, n] of Object.entries(s.seeds)) if (!Number.isFinite(n) || n < 0) s.seeds[id] = 0;
  s.money = Math.max(0, s.money);
  s.speed = [0, 1, 2, 3].includes(s.speed) ? s.speed : 1;
  if (!s.policy) s.policy = { autoBuySeeds: true, useFertilizer: true };
  if (!Array.isArray(s.trucks)) s.trucks = [];
  if (!Array.isArray(s.ledger)) s.ledger = [];
  return s;
}
