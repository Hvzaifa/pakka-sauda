// Pakka Sauda: crop helpers. Pure, safe on server and client.
// The crop catalogue itself lives in the `crops` table (supabase/patches/001_crops_and_grading.sql) and is read with
// getCrops() in lib/queries.ts, so an admin can add a crop without a code change. Nothing here names a crop.
import type { CropLite, ReferencePrice } from './types';

/** Pictures a crop can use (drawn by components/farmer/CropArt.tsx). 'plant' is the generic fallback. */
export const CROP_ICON_KEYS = [
  'plant', 'potato', 'wheat', 'rice', 'cotton', 'sugarcane', 'maize', 'onion', 'tomato', 'garlic', 'chilli', 'carrot',
  'peas', 'cauliflower', 'mango', 'kinnow', 'guava', 'leafy', 'fruit_tree', 'nut', 'flower',
] as const;
export type CropIconKey = (typeof CROP_ICON_KEYS)[number];
export const isCropIconKey = (k: string | null | undefined): k is CropIconKey => CROP_ICON_KEYS.includes(k as CropIconKey);

/** Crop ids are lowercase slugs: they appear in URLs and SQL rows. */
export const CROP_ID_PATTERN = /^[a-z][a-z0-9_]{1,39}$/;

/** Display info for a crop id. An id missing from the catalogue (an old row) shows the id itself and the word "crop". */
export function cropLite(crops: readonly CropLite[], id: string): CropLite {
  return (
    crops.find((c) => c.id === id) ?? { id, name_en: id.charAt(0).toUpperCase() + id.slice(1).replace(/_/g, ' '), name_ur: 'فصل', icon: null }
  );
}

const ILLUSTRATIVE = 'ILLUSTRATIVE';
const MAIN_MARKET = 'Lahore';

/** A sourced row always beats ILLUSTRATIVE; then newest first; then the main market comes first. */
function compareRefs(a: ReferencePrice, b: ReferencePrice): number {
  const ai = a.source === ILLUSTRATIVE ? 1 : 0;
  const bi = b.source === ILLUSTRATIVE ? 1 : 0;
  if (ai !== bi) return ai - bi;
  if (a.source_date !== b.source_date) return a.source_date < b.source_date ? 1 : -1;
  if (a.market !== b.market) return a.market === MAIN_MARKET ? -1 : b.market === MAIN_MARKET ? 1 : 0;
  return b.id - a.id;
}

/** The latest row for each crop + market, so old prices entered earlier don't crowd the screen. */
export function latestReferencePrices(prices: ReferencePrice[], crops?: readonly string[]): ReferencePrice[] {
  const seen = new Set<string>();
  const out: ReferencePrice[] = [];
  for (const p of [...prices].sort(compareRefs)) {
    if (crops && !crops.includes(p.crop)) continue;
    const key = `${p.crop}|${p.market}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

/** The one reference price to guide a farmer or buyer for this crop, or undefined if none is on file. */
export function pickReference(prices: ReferencePrice[], crop: string | null | undefined): ReferencePrice | undefined {
  if (!crop) return undefined;
  return prices.filter((p) => p.crop === crop).sort(compareRefs)[0];
}
