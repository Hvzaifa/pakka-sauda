// Pakka Sauda: Zod input schemas for every server action. FROZEN after Phase 0. Owner: Workstream A.
// UIs import the inferred input types so the call sites match the actions exactly.
import { z } from 'zod';
import { CROP_ICON_KEYS, CROP_ID_PATTERN } from './crops';
import { PRICE_UNITS, type PriceUnit } from './format';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const grade = z.enum(['A', 'B', 'C']);
const price = z.number().positive().max(10_000); // rupees per kg
const kg = z.number().positive().max(10_000_000);
// A crops.id. Whether it exists (and is active) is checked against the catalogue in the action.
const cropId = z.string().trim().regex(CROP_ID_PATTERN, 'Use 2–40 lowercase letters, digits or _ (e.g. sweet_potato)');
const attributeKey = z.string().trim().regex(CROP_ID_PATTERN, 'Use 2–40 lowercase letters, digits or _ (e.g. moisture_pct)');
const qualityValue = z.union([z.string().trim().min(1).max(40), z.number().finite()]);
const keywords = z.array(z.string().trim().min(1).max(40)).max(40);

export const CreateListingSchema = z
  .object({
    crop: cropId,
    qualityValues: z.record(attributeKey, qualityValue).optional(), // farmer's own answers; checked against the profile
    qtyLowKg: kg,
    qtyHighKg: kg,
    expectedGrade: grade,
    minPricePerKg: price,
    readyFrom: isoDate,
    readyTo: isoDate,
    voiceTranscript: z.string().max(4000).optional(),
  })
  .refine((v) => v.qtyHighKg >= v.qtyLowKg, { message: 'High estimate is below low estimate', path: ['qtyHighKg'] })
  .refine((v) => v.readyTo >= v.readyFrom, { message: 'Ready-to date is before ready-from', path: ['readyTo'] });
export type CreateListingInput = z.infer<typeof CreateListingSchema>;

export const PlaceBidSchema = z.object({
  listingId: z.string().uuid(),
  priceA: price,
  priceB: price.nullable(),
  priceC: price.nullable(),
  collectionDate: isoDate,
  loadingPaidBy: z.enum(['buyer', 'farmer']),
  note: z.string().max(500).optional(),
});
export type PlaceBidInput = z.infer<typeof PlaceBidSchema>;

export const RecordCollectionSchema = z.object({
  saudaId: z.string().uuid(),
  weighedKg: kg,
  grade,
  note: z.string().max(1000).optional(),
});
export type RecordCollectionInput = z.infer<typeof RecordCollectionSchema>;

export const FarmerDisputeSchema = z.object({
  saudaId: z.string().uuid(),
  claimedGrade: grade,
  reason: z.string().max(1000).optional(),
});
export type FarmerDisputeInput = z.infer<typeof FarmerDisputeSchema>;

export const ResolveDisputeSchema = z.object({
  saudaId: z.string().uuid(),
  grade,
  note: z.string().min(1).max(1000),
});
export type ResolveDisputeInput = z.infer<typeof ResolveDisputeSchema>;

export const CancelSaudaSchema = z.object({
  saudaId: z.string().uuid(),
  reason: z.enum([
    'token_expired',
    'grade_not_accepted',
    'shortfall',
    'buyer_walked_away',
    'crop_loss',
    'farmer_sold_elsewhere',
    'dispute_unresolved',
  ]),
});
export type CancelSaudaInput = z.infer<typeof CancelSaudaSchema>;

export const IdSchema = z.string().uuid();

/** Admin records an official rate exactly as published; the action converts it to rupees per kg. */
export const AddReferencePriceSchema = z.object({
  crop: cropId,
  market: z.string().trim().min(2).max(60),
  sourcePrice: z.number().positive().max(10_000_000),
  sourceUnit: z.enum(Object.keys(PRICE_UNITS) as [PriceUnit, ...PriceUnit[]]),
  source: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .refine((s) => s.toUpperCase() !== 'ILLUSTRATIVE', 'Name the real source, e.g. AMIS Punjab'),
  sourceDate: isoDate,
});
export type AddReferencePriceInput = z.infer<typeof AddReferencePriceSchema>;

// ---- Crops and grading (admin only; app/actions/grading.ts) ----

/** Admin adds a crop to the catalogue, optionally starting from another crop's current grading profile. */
export const AddCropSchema = z.object({
  id: cropId,
  nameEn: z.string().trim().min(2).max(60),
  nameUr: z.string().trim().min(1).max(60),
  keywords: keywords.min(1, 'Add at least one word a farmer would say for this crop'),
  icon: z.enum(CROP_ICON_KEYS),
  copyGradingFrom: cropId.nullable(),
});
export type AddCropInput = z.infer<typeof AddCropSchema>;

const QualityOptionSchema = z.object({
  value: attributeKey,
  labelEn: z.string().trim().min(1).max(60),
  labelUr: z.string().trim().min(1).max(60),
  keywords,
});

/** Admin adds an attribute to the shared library. Choice options are listed BEST FIRST. Attributes are never edited. */
export const AddQualityAttributeSchema = z
  .object({
    key: attributeKey,
    labelEn: z.string().trim().min(2).max(60),
    labelUr: z.string().trim().min(1).max(60),
    kind: z.enum(['choice', 'number']),
    unit: z.string().trim().max(12).nullable(),
    better: z.enum(['lower', 'higher']).nullable(),
    minValue: z.number().finite().nullable(),
    maxValue: z.number().finite().nullable(),
    options: z.array(QualityOptionSchema).max(8),
    measuredBy: z.enum(['farmer', 'inspector']),
  })
  .refine((v) => v.kind !== 'choice' || v.options.length >= 2, { message: 'A choice needs at least two options', path: ['options'] })
  .refine((v) => v.kind !== 'choice' || new Set(v.options.map((o) => o.value)).size === v.options.length, {
    message: 'Option values must be unique',
    path: ['options'],
  })
  .refine((v) => v.kind !== 'number' || v.better != null, { message: 'Say whether lower or higher is better', path: ['better'] })
  .refine((v) => v.minValue == null || v.maxValue == null || v.minValue < v.maxValue, { message: 'Minimum must be below maximum', path: ['maxValue'] });
export type AddQualityAttributeInput = z.infer<typeof AddQualityAttributeSchema>;

/** Admin publishes a new version of a crop's grading profile. Limit = the worst value a grade accepts; null = any. */
export const PublishGradingProfileSchema = z
  .object({
    crop: cropId,
    kind: z.enum(['official', 'market', 'custom']),
    illustrative: z.boolean(),
    standardName: z.string().trim().min(2).max(120).nullable(),
    source: z.string().trim().min(2).max(120).nullable(),
    effectiveDate: isoDate.nullable(),
    notes: z.string().trim().max(1000).nullable(),
    criteria: z
      .array(
        z.object({
          attributeKey,
          required: z.boolean(),
          limits: z.object({ A: qualityValue.nullable(), B: qualityValue.nullable(), C: qualityValue.nullable() }),
        }),
      )
      .min(1, 'Add at least one quality attribute')
      .max(20),
  })
  // Never label custom criteria as an official standard (feature rule): official needs the real reference.
  .refine((v) => v.kind !== 'official' || (!v.illustrative && v.standardName && v.source && v.effectiveDate), {
    message: 'An official profile needs the standard name, publisher and effective date, and cannot be illustrative',
    path: ['kind'],
  });
export type PublishGradingProfileInput = z.infer<typeof PublishGradingProfileSchema>;
