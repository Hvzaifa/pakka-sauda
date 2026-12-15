// Pakka Sauda: tests for the product-independent grading engine (lib/grading.ts), using the seeded profiles.
import { describe, expect, it } from 'vitest';
import { criteriaErrors, describeLimit, evaluate, gradeMeaningUr, meetsLimit, validateValues } from './grading';
import { gradings, qualityAttributes } from './fixtures';
import type { GradingCriterion } from './types';

const potato = gradings.potato;
const wheat = gradings.wheat;
const attr = (key: string) => qualityAttributes.find((a) => a.key === key)!;

describe('evaluate', () => {
  it.each([
    [{ size: 'large', marks: 'none', firmness: 'firm' }, 'A'],
    [{ size: 'large', marks: 'some' }, 'B'],
    [{ size: 'medium' }, 'B'],
    [{ size: 'small' }, 'C'],
    [{ firmness: 'soft' }, 'C'],
    [{ size: 'large', damaged_pct: 7 }, 'B'],
    [{ damaged_pct: 25 }, null], // fails even C
    [{ decay: 'present' }, null],
  ])('potato %o -> %s', (values, want) => expect(evaluate(potato, values).grade).toBe(want));

  it('the same answer means a different grade on another crop profile', () => {
    expect(evaluate(wheat, { moisture_pct: 13 }).grade).toBe('B');
    expect(evaluate(wheat, { moisture_pct: 17 }).belowGrade).toBe(true);
    expect(evaluate(wheat, { grain_size: 'bold', dryness: 'dry' }).grade).toBe('A');
  });

  it('suggests nothing when nothing is answered, and reports the breakdown', () => {
    const e = evaluate(potato, {});
    expect(e.grade).toBeNull();
    expect(e.belowGrade).toBe(false);
    expect(e.checks.map((c) => c.attribute.key)).toEqual(['size', 'marks', 'firmness', 'decay', 'damaged_pct']);
  });

  it('can grade only what one party measures', () => {
    expect(evaluate(potato, { size: 'large', damaged_pct: 50 }, 'farmer').grade).toBe('A');
    expect(evaluate(potato, { size: 'large', damaged_pct: 50 }).grade).toBeNull();
  });
});

describe('validateValues', () => {
  it('accepts valid answers and rejects the rest', () => {
    expect(validateValues(potato, { size: 'large', damaged_pct: 3 })).toEqual([]);
    expect(validateValues(potato, { size: 'huge' })).toEqual(['size:NOT_AN_OPTION']);
    expect(validateValues(potato, { damaged_pct: 120 })).toEqual(['damaged_pct:ABOVE_MAX']);
    expect(validateValues(potato, { moisture_pct: 10 })).toEqual(['moisture_pct:NOT_IN_PROFILE']);
    expect(validateValues(potato, { damaged_pct: 3 }, 'farmer')).toEqual(['damaged_pct:NOT_IN_PROFILE']);
  });
});

describe('criteriaErrors', () => {
  const c = (attribute_key: string, A: string | number | null, B: string | number | null, C: string | number | null): GradingCriterion => ({
    attribute_key,
    required: false,
    limits: { A, B, C },
  });
  it('accepts the seeded profiles', () => {
    expect(criteriaErrors(qualityAttributes, potato.profile.criteria)).toEqual([]);
    expect(criteriaErrors(qualityAttributes, wheat.profile.criteria)).toEqual([]);
  });
  it('requires A at least as strict as B, and B as C, for both directions', () => {
    expect(criteriaErrors(qualityAttributes, [c('size', 'medium', 'large', null)])).toEqual(['size:LIMITS_OUT_OF_ORDER']);
    expect(criteriaErrors(qualityAttributes, [c('moisture_pct', 14, 12, 16)])).toEqual(['moisture_pct:LIMITS_OUT_OF_ORDER']);
    expect(criteriaErrors(qualityAttributes, [c('test_weight', 76, 72, 68)])).toEqual([]);
    expect(criteriaErrors(qualityAttributes, [c('test_weight', 68, 72, null)])).toEqual(['test_weight:LIMITS_OUT_OF_ORDER']);
    expect(criteriaErrors(qualityAttributes, [c('size', 'large', null, null)])).toEqual([]); // B and C: any
  });
  it('rejects unknown attributes, bad limits, duplicates and empty rows', () => {
    expect(criteriaErrors(qualityAttributes, [c('shine', 'a', null, null)])).toEqual(['shine:UNKNOWN_ATTRIBUTE']);
    expect(criteriaErrors(qualityAttributes, [c('size', 'giant', null, null)])).toEqual(['size:BAD_LIMIT_A']);
    expect(criteriaErrors(qualityAttributes, [c('size', null, null, null)])).toEqual(['size:NO_LIMITS']);
    expect(criteriaErrors(qualityAttributes, [c('size', 'large', null, null), c('size', 'large', null, null)])).toEqual(['size:DUPLICATE_ATTRIBUTE']);
    expect(criteriaErrors(qualityAttributes, [])).toEqual(['PROFILE_NEEDS_CRITERIA']);
  });
});

describe('meanings', () => {
  it('builds the farmer’s grade meaning from the profile, per crop', () => {
    expect(gradeMeaningUr(potato, 'A')).toBe('بڑا سائز، بے داغ، سخت، گلن سڑن نہیں');
    expect(gradeMeaningUr(wheat, 'C')).toBe('باریک دانہ، گیلا، گلن سڑن نہیں');
    expect(gradeMeaningUr(null, 'A')).toBe('');
  });
  it('describes limits for buyers', () => {
    expect(describeLimit(attr('size'), 'medium', 'en')).toBe('Medium or better');
    expect(describeLimit(attr('size'), 'small', 'en')).toBe('Any');
    expect(describeLimit(attr('moisture_pct'), 14, 'en')).toBe('≤ 14%');
    expect(describeLimit(attr('test_weight'), 76, 'en')).toBe('≥ 76 kg/hl');
    expect(meetsLimit(attr('test_weight'), 76, 80)).toBe(true);
  });
});
