// Jam dunia diturunkan dari simTime (sehingga konsisten dengan save & kecepatan game).
// Siang (05:00–19:00) = 1 menit nyata per jam, malam (19:00–05:00) = 0,4 menit per jam.
// Satu hari = 18 menit pada kecepatan 1×. Permainan baru dimulai pukul 07:00.
import { DAY_START_HOUR } from './constants.js';

export const DAY_MINUTES = 18;
const DAY_SEG = 14; // menit untuk 05:00–19:00

function minuteOfHour(h) { // posisi menit dalam siklus untuk jam h (dimulai 05:00)
  const hh = ((h - 5) % 24 + 24) % 24;
  return hh <= 14 ? hh : DAY_SEG + (hh - 14) * 0.4;
}
const OFFSET = minuteOfHour(DAY_START_HOUR);

export function clockAt(simTime) {
  const total = simTime / 60000 + OFFSET;
  const day = Math.floor(total / DAY_MINUTES) + 1;
  const t = ((total % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  const hour = t < DAY_SEG ? 5 + t : (19 + (t - DAY_SEG) * 2.5) % 24;
  return { day, hour, phase: phaseOf(hour), label: fmtHour(hour) };
}

export function phaseOf(h) {
  if (h >= 5 && h < 11) return 'pagi';
  if (h >= 11 && h < 15) return 'siang';
  if (h >= 15 && h < 19) return 'sore';
  return 'malam';
}
export const PHASE_NAME = { pagi: 'Pagi', siang: 'Siang', sore: 'Sore', malam: 'Malam' };
export const PHASE_ICON = { pagi: '🌅', siang: '☀️', sore: '🌇', malam: '🌙' };
export function fmtHour(h) { const hh = Math.floor(h), mm = Math.floor((h - hh) * 60); return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; }
export const inHours = (h, [a, b]) => h >= a && h < b;
