// Pakka Sauda: deterministic reading of the farmer's own words for the crop and the quality of his produce.
// Owner: Workstream C. Pure, no AI: AGENTS.md rule 7 says AI never decides grades. Nothing here names a crop or a
// quality rule: crop words come from the crops table and quality words from each attribute option's keywords
// (supabase/patches/001_crops_and_grading.sql). The grade itself is suggested by lib/grading.ts evaluate(), read back
// to the farmer, and he confirms or changes it. Unclear speech gives no value.
import type { Crop, QualityAttribute, QualityValues } from '../types';
import { normalise } from './parse-number';

const word = (w: string) => normalise(w).join(' ').replace(/\.+$/, '');
const joined = (t: string) => ` ${normalise(t).join(' ')} `;

// ---- crop ----

/** The catalogue crop he named (the first one, if he named several), or null if no crop name was heard.
 *  Whole words only, so آم (mango) never matches inside آمدنی. The farmer confirms the crop on the read-back. */
export function matchCrop(transcript: string, crops: readonly Pick<Crop, 'id' | 'keywords'>[]): string | null {
  const byWord = new Map<string, string>();
  for (const c of crops) for (const k of c.keywords) if (!byWord.has(word(k))) byWord.set(word(k), c.id);
  for (const token of normalise(transcript)) {
    const id = byWord.get(token.replace(/\.+$/, ''));
    if (id) return id;
  }
  return null;
}

// ---- quality ----

/** The value of each choice attribute he described, from the options' keywords. A keyword must start a word
 *  (suffixes allowed: داغ matches داغوں). When several match, the longest keyword wins, so the clean or negated
 *  phrase beats the bare word: 'داغ نہیں' (no marks) beats 'داغ' (marks), 'زیادہ داغ' (many) beats 'داغ' (some).
 *  Number attributes are measured by an inspector and are never read from speech. */
export function readQualityValues(transcript: string, attributes: readonly QualityAttribute[]): QualityValues {
  const t = joined(transcript);
  const out: QualityValues = {};
  for (const a of attributes) {
    if (a.kind !== 'choice') continue;
    let best: { value: string; length: number } | null = null;
    for (const o of a.options) {
      for (const k of o.keywords) {
        const w = word(k);
        if (w && t.includes(` ${w}`) && (!best || w.length > best.length)) best = { value: o.value, length: w.length };
      }
    }
    if (best) out[a.key] = best.value;
  }
  return out;
}
