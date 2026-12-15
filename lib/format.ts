// Pakka Sauda: display helpers. FROZEN after Phase 0. Owner: Workstream A. Pure functions, safe on server and client.
import { CONFIG } from './config';

const r2 = (n: number) => Math.round(n * 100) / 100;

/** 358800 -> "Rs 358,800" (buyer/admin screens). */
export const formatRs = (n: number) => `Rs ${Math.round(n).toLocaleString('en-US')}`;

/** 358800 -> "Rs 3,58,800" (South Asian grouping, used on farmer screens and in the demo script). */
export const formatRsPK = (n: number) => `Rs ${Math.round(n).toLocaleString('en-IN')}`;

export const formatKg = (kg: number) => `${Math.round(kg).toLocaleString('en-US')} kg`;

export const kgToMann = (kg: number) => r2(kg / CONFIG.KG_PER_MANN);
export const mannToKg = (mann: number) => r2(mann * CONFIG.KG_PER_MANN);

/** Rs 45/kg -> Rs 1,800 per mann (40 kg). */
export const perKgToPerMann = (rsPerKg: number) => r2(rsPerKg * CONFIG.KG_PER_MANN);
export const perMannToPerKg = (rsPerMann: number) => r2(rsPerMann / CONFIG.KG_PER_MANN);

/** Units official rate lists publish in (AMIS Punjab uses Rs per 100 kg; mandis and support prices use per 40 kg). */
export const PRICE_UNITS = {
  per_kg: { kg: 1, label: 'Rs per kg' },
  per_40kg: { kg: 40, label: 'Rs per 40 kg (mann)' },
  per_100kg: { kg: 100, label: 'Rs per 100 kg' },
} as const;
export type PriceUnit = keyof typeof PRICE_UNITS;

/** A price as published -> rupees per kg. e.g. 4,000 per 100 kg -> 40; 1,600 per 40 kg -> 40. */
export const toPerKg = (price: number, unit: PriceUnit) => r2(price / PRICE_UNITS[unit].kg);

/** One spoken estimate -> listing range, +/- QTY_RANGE_PERCENT, rounded to 100 kg. */
export function estimateToRange(estimateKg: number): { low: number; high: number } {
  const pct = CONFIG.QTY_RANGE_PERCENT / 100;
  const round100 = (n: number) => Math.round(n / 100) * 100;
  return { low: round100(estimateKg * (1 - pct)), high: round100(estimateKg * (1 + pct)) };
}

/** ISO date -> "14 Oct". */
export const formatDate = (iso: string) =>
  new Date(iso + (iso.length === 10 ? 'T00:00:00' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
