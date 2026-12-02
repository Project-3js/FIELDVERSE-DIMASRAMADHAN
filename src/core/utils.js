import { GRID, CHUNK, CHUNKS_PER_SIDE } from './constants.js';

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const key = (x, z) => z * GRID + x;
export const inBounds = (x, z) => x >= 0 && z >= 0 && x < GRID && z < GRID;
export const chunkIndexOf = (x, z) => Math.floor(z / CHUNK) * CHUNKS_PER_SIDE + Math.floor(x / CHUNK);

// RNG deterministik (mulberry32)
export function makeRng(seed = Date.now()) {
  let a = seed >>> 0;
  const rng = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.int = (min, max) => Math.floor(rng() * (max - min + 1)) + min;
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  return rng;
}

export function formatMoney(v) {
  const n = Math.round(v);
  const s = Math.abs(n).toLocaleString('id-ID');
  return (n < 0 ? '-' : '') + 'F$ ' + s;
}

export function formatDuration(ms) {
  ms = Math.max(0, ms);
  const s = Math.ceil(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h > 0) return `${h}j ${m}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}d`;
  return `${sec}d`;
}

// Hash FNV-1a untuk checksum save
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

export function deepClone(o) { return JSON.parse(JSON.stringify(o)); }

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
