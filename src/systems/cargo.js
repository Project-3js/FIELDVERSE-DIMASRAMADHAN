// Utilitas wadah barang (tas Manajer, bak kendaraan). Wadah = { item: qty }.
export const cargoTotal = (c) => Object.values(c || {}).reduce((a, n) => a + n, 0);
export function cargoAdd(c, item, qty) { if (qty > 0) c[item] = (c[item] || 0) + qty; return qty; }
export function cargoTake(c, item, qty) {
  const have = c[item] || 0; const n = Math.min(have, qty);
  if (n <= 0) return 0;
  c[item] = have - n; if (c[item] <= 0) delete c[item];
  return n;
}
