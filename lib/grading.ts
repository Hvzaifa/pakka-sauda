// Pakka Sauda: the grading engine. Pure, safe on server and client. Owner: Workstream A. Tested in grading.test.ts.
// Product-independent: it knows attribute KINDS (choice, number), never crops. Every rule comes from a grading
// profile version in the database (supabase/patches/001_crops_and_grading.sql):
//   - each criterion names an attribute and, per grade, the WORST value that grade accepts (null = no limit);
//   - a choice attribute lists its options best first; a number attribute says whether lower or higher is better;
//   - the suggested grade is the best grade (A, then B, then C) whose limits every answered attribute meets;
//   - if an answer fails even C, the lot is below grade (no suggestion).
// The result is only a SUGGESTION (AGENTS.md rule 7): the farmer confirms his expected grade, the buyer records the
// delivered grade at collection, and a dispute goes to the reviewer.
import { GRADES, type Grade, type Grading, type GradingCriterion, type QualityAttribute, type QualityValue, type QualityValues } from './types';

export type MeasuredBy = QualityAttribute['measured_by'];

const optionIndex = (a: QualityAttribute, v: QualityValue | null) => (typeof v === 'string' ? a.options.findIndex((o) => o.value === v) : -1);

/** Error code for one value against its attribute definition, or null when the value is valid. */
export function valueError(a: QualityAttribute, value: QualityValue): string | null {
  if (a.kind === 'choice') return optionIndex(a, value) >= 0 ? null : `${a.key}:NOT_AN_OPTION`;
  if (typeof value !== 'number' || !Number.isFinite(value)) return `${a.key}:NOT_A_NUMBER`;
  if (a.min_value != null && value < a.min_value) return `${a.key}:BELOW_MIN`;
  if (a.max_value != null && value > a.max_value) return `${a.key}:ABOVE_MAX`;
  return null;
}

/** Does the value meet the limit (the worst value the grade accepts)? A null limit accepts anything. */
export function meetsLimit(a: QualityAttribute, limit: QualityValue | null, value: QualityValue): boolean {
  if (limit == null) return true;
  if (a.kind === 'choice') {
    const v = optionIndex(a, value);
    const l = optionIndex(a, limit);
    return v >= 0 && l >= 0 && v <= l;
  }
  if (typeof value !== 'number' || typeof limit !== 'number') return false;
  return a.better === 'higher' ? value >= limit : value <= limit;
}

/** The profile's criteria joined with their attribute, in display order; optionally only one party's attributes. */
export function criteriaOf(g: Grading, measuredBy?: MeasuredBy): Array<{ criterion: GradingCriterion; attribute: QualityAttribute }> {
  const byKey = new Map(g.attributes.map((a) => [a.key, a]));
  return g.profile.criteria.flatMap((criterion) => {
    const attribute = byKey.get(criterion.attribute_key);
    return attribute && (!measuredBy || attribute.measured_by === measuredBy) ? [{ criterion, attribute }] : [];
  });
}

/** Error codes for submitted values: unknown keys, values of the wrong kind, numbers out of range. Empty = valid. */
export function validateValues(g: Grading, values: QualityValues, measuredBy?: MeasuredBy): string[] {
  const inScope = new Map(criteriaOf(g, measuredBy).map(({ attribute }) => [attribute.key, attribute]));
  return Object.entries(values).flatMap(([key, value]) => {
    const a = inScope.get(key);
    if (!a) return [`${key}:NOT_IN_PROFILE`];
    const err = valueError(a, value);
    return err ? [err] : [];
  });
}

export interface CriterionCheck {
  attribute: QualityAttribute;
  required: boolean;
  limits: Record<Grade, QualityValue | null>;
  value: QualityValue | null; // null = not answered (or not valid)
  meets: Record<Grade, boolean> | null; // null when not answered
}

export interface Evaluation {
  grade: Grade | null; // suggestion; null = nothing answered, or below grade
  belowGrade: boolean; // something was answered and it fails even grade C
  answered: number;
  missingRequired: string[]; // attribute keys
  checks: CriterionCheck[]; // the per-attribute breakdown, for display
}

/** Suggests a grade from the values. Unanswered attributes don't count against any grade. */
export function evaluate(g: Grading, values: QualityValues, measuredBy?: MeasuredBy): Evaluation {
  const checks: CriterionCheck[] = criteriaOf(g, measuredBy).map(({ criterion, attribute }) => {
    const raw = values[attribute.key];
    const value = raw == null || valueError(attribute, raw) ? null : raw;
    return {
      attribute,
      required: criterion.required,
      limits: criterion.limits,
      value,
      meets:
        value == null
          ? null
          : { A: meetsLimit(attribute, criterion.limits.A, value), B: meetsLimit(attribute, criterion.limits.B, value), C: meetsLimit(attribute, criterion.limits.C, value) },
    };
  });
  const answered = checks.filter((c) => c.meets).length;
  const grade = answered === 0 ? null : (GRADES.find((gr) => checks.every((c) => c.meets == null || c.meets[gr])) ?? null);
  return {
    grade,
    belowGrade: answered > 0 && grade == null,
    answered,
    missingRequired: checks.filter((c) => c.required && c.value == null).map((c) => c.attribute.key),
    checks,
  };
}

/** Is `stricter` at least as strict a limit as `looser`? null means "no limit", the loosest possible. */
function atLeastAsStrict(a: QualityAttribute, stricter: QualityValue | null, looser: QualityValue | null): boolean {
  if (looser == null) return true;
  if (stricter == null) return false;
  if (a.kind === 'choice') return optionIndex(a, stricter) <= optionIndex(a, looser);
  return a.better === 'higher' ? Number(stricter) >= Number(looser) : Number(stricter) <= Number(looser);
}

/** Error codes for a profile the admin wants to publish. Grade A must be at least as strict as B, and B as C. */
export function criteriaErrors(attributes: readonly QualityAttribute[], criteria: readonly GradingCriterion[]): string[] {
  const errors: string[] = [];
  if (criteria.length === 0) errors.push('PROFILE_NEEDS_CRITERIA');
  const byKey = new Map(attributes.map((a) => [a.key, a]));
  const seen = new Set<string>();
  for (const c of criteria) {
    const key = c.attribute_key;
    if (seen.has(key)) errors.push(`${key}:DUPLICATE_ATTRIBUTE`);
    seen.add(key);
    const a = byKey.get(key);
    if (!a) {
      errors.push(`${key}:UNKNOWN_ATTRIBUTE`);
      continue;
    }
    const bad = GRADES.filter((g) => c.limits[g] != null && valueError(a, c.limits[g]!) != null);
    for (const g of bad) errors.push(`${key}:BAD_LIMIT_${g}`);
    if (bad.length > 0) continue;
    if (GRADES.every((g) => c.limits[g] == null)) errors.push(`${key}:NO_LIMITS`);
    else if (!atLeastAsStrict(a, c.limits.A, c.limits.B) || !atLeastAsStrict(a, c.limits.B, c.limits.C)) errors.push(`${key}:LIMITS_OUT_OF_ORDER`);
  }
  return errors;
}

const num = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const withUnit = (a: QualityAttribute, n: number) => `${num(n)}${a.unit ? (a.unit === '%' ? '%' : ` ${a.unit}`) : ''}`;

/** A value as text, e.g. 'Large' / 'بڑا سائز' or '12%'. */
export function describeValue(a: QualityAttribute, value: QualityValue, lang: 'en' | 'ur'): string {
  if (a.kind === 'number') return typeof value === 'number' ? withUnit(a, value) : String(value);
  const o = a.options[optionIndex(a, value)];
  return o ? (lang === 'en' ? o.label_en : o.label_ur) : String(value);
}

/** What a grade's limit allows, e.g. 'Medium or better', '≤ 14%'; in Urdu the option itself, or 'نمی 14% تک'. */
export function describeLimit(a: QualityAttribute, limit: QualityValue | null, lang: 'en' | 'ur'): string {
  if (limit == null) return lang === 'en' ? 'Any' : '';
  if (a.kind === 'number') {
    if (typeof limit !== 'number') return String(limit);
    if (lang === 'en') return `${a.better === 'higher' ? '≥' : '≤'} ${withUnit(a, limit)}`;
    return a.better === 'higher' ? `${a.label_ur} کم از کم ${withUnit(a, limit)}` : `${a.label_ur} ${withUnit(a, limit)} تک`;
  }
  const i = optionIndex(a, limit);
  const o = a.options[i];
  if (!o) return String(limit);
  if (lang === 'ur') return o.label_ur;
  if (i === 0) return o.label_en;
  return i === a.options.length - 1 ? 'Any' : `${o.label_en} or better`;
}

/** One-line Urdu meaning of a grade for farmer screens, built from the farmer-measurable criteria. '' if none. */
export function gradeMeaningUr(g: Grading | null | undefined, grade: Grade): string {
  if (!g) return '';
  return criteriaOf(g, 'farmer')
    .map(({ criterion, attribute }) => describeLimit(attribute, criterion.limits[grade], 'ur'))
    .filter(Boolean)
    .join('، ');
}

/** English label for a profile version, e.g. 'v2 · Market' (callers show ILLUSTRATIVE separately). */
export function profileLabel(p: Grading['profile']): string {
  const kind = { official: 'Official', market: 'Market', custom: 'Custom' }[p.kind];
  return `v${p.version} · ${kind}${p.standard_name ? ` · ${p.standard_name}` : ''}`;
}
