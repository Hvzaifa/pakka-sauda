'use server';
// Pakka Sauda: crop catalogue and grading configuration. Owner: Workstream A. Admin only.
// Adding a crop, an attribute or a profile version is data, never code: lib/grading.ts reads whatever is stored.
// Published versions are immutable (triggers in supabase/patches/001_crops_and_grading.sql), so listings graded
// against an older version keep their meaning.
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { criteriaErrors } from '@/lib/grading';
import { getCrops, getCurrentGrading, getQualityAttributes } from '@/lib/queries';
import {
  AddCropSchema,
  AddQualityAttributeSchema,
  PublishGradingProfileSchema,
  type AddCropInput,
  type AddQualityAttributeInput,
  type PublishGradingProfileInput,
} from '@/lib/schemas';
import { requireUser } from '@/lib/session';
import type { ActionResult, Grading, GradingCriterion } from '@/lib/types';
import { normalise } from '@/lib/voice/parse-number';
import { run } from './_result';

const spoken = (w: string) => normalise(w).join(' ').replace(/\.+$/, '');

async function publish(args: {
  crop: string;
  kind: Grading['profile']['kind'];
  illustrative: boolean;
  standardName: string | null;
  source: string | null;
  effectiveDate: string | null;
  notes: string | null;
  criteria: GradingCriterion[];
  actor: string;
}): Promise<number> {
  const { data, error } = await db().rpc('publish_grading_profile', {
    p_crop: args.crop,
    p_kind: args.kind,
    p_illustrative: args.illustrative,
    p_standard_name: args.standardName,
    p_source: args.source,
    p_effective_date: args.effectiveDate,
    p_notes: args.notes,
    p_criteria: args.criteria,
    p_actor: args.actor,
  });
  if (error) throw new Error(error.message.includes('PROFILE_') || error.message.includes('UNKNOWN_CROP') ? error.message : `DB_ERROR:${error.message}`);
  return Number(data);
}

/** Adds a crop. Its spoken words must not already name another crop. It can start from another crop's profile. */
export async function addCrop(input: AddCropInput): Promise<ActionResult<{ id: string }>> {
  return run(async () => {
    const user = await requireUser('admin');
    const v = AddCropSchema.parse(input);
    const crops = await getCrops();
    if (crops.some((c) => c.id === v.id)) throw new Error('CROP_EXISTS');
    const taken = new Set(crops.flatMap((c) => c.keywords.map(spoken)));
    const keywords = [...new Set(v.keywords)];
    const clash = keywords.find((k) => taken.has(spoken(k)));
    if (clash) throw new Error(`KEYWORD_IN_USE:${clash}`);

    let template: Grading | null = null;
    if (v.copyGradingFrom) {
      template = await getCurrentGrading(v.copyGradingFrom);
      if (!template) throw new Error('NO_PROFILE_TO_COPY');
    }

    const { error } = await db().from('crops').insert({ id: v.id, name_en: v.nameEn, name_ur: v.nameUr, keywords, icon: v.icon });
    if (error) throw new Error(error.code === '23505' ? 'CROP_EXISTS' : `DB_ERROR:${error.message}`);

    if (template) {
      // An official standard for one crop is not a standard for another: a copy of one becomes custom + illustrative.
      const p = template.profile;
      const official = p.kind === 'official';
      await publish({
        crop: v.id,
        kind: official ? 'custom' : p.kind,
        illustrative: official || p.illustrative,
        standardName: official ? null : p.standard_name,
        source: official ? 'ILLUSTRATIVE' : p.source,
        effectiveDate: official ? null : p.effective_date,
        notes: `Copied from ${v.copyGradingFrom} v${p.version}. Review the thresholds for ${v.nameEn}.`,
        criteria: p.criteria,
        actor: user.id,
      });
    }
    revalidatePath('/', 'layout');
    return { id: v.id };
  });
}

/** Adds a quality attribute to the shared library. Attributes are never edited (old answers point at them). */
export async function addQualityAttribute(input: AddQualityAttributeInput): Promise<ActionResult<{ key: string }>> {
  return run(async () => {
    await requireUser('admin');
    const v = AddQualityAttributeSchema.parse(input);
    const choice = v.kind === 'choice';
    const { error } = await db()
      .from('quality_attributes')
      .insert({
        key: v.key,
        label_en: v.labelEn,
        label_ur: v.labelUr,
        kind: v.kind,
        unit: choice ? null : v.unit || null,
        better: choice ? null : v.better,
        min_value: choice ? null : v.minValue,
        max_value: choice ? null : v.maxValue,
        options: choice ? v.options.map((o) => ({ value: o.value, label_en: o.labelEn, label_ur: o.labelUr, keywords: o.keywords })) : [],
        measured_by: v.measuredBy,
      });
    if (error) throw new Error(error.code === '23505' ? 'ATTRIBUTE_EXISTS' : `DB_ERROR:${error.message}`);
    revalidatePath('/admin/grading');
    return { key: v.key };
  });
}

/** Publishes a new version of a crop's grading profile; the previous version stays as history. */
export async function publishGradingProfile(input: PublishGradingProfileInput): Promise<ActionResult<{ id: number }>> {
  return run(async () => {
    const user = await requireUser('admin');
    const v = PublishGradingProfileSchema.parse(input);
    if (!(await getCrops()).some((c) => c.id === v.crop)) throw new Error('UNKNOWN_CROP');
    const criteria: GradingCriterion[] = v.criteria.map((c) => ({ attribute_key: c.attributeKey, required: c.required, limits: c.limits }));
    const errors = criteriaErrors(await getQualityAttributes(), criteria);
    if (errors.length > 0) throw new Error(`BAD_CRITERIA:${errors[0]}`);
    const id = await publish({
      crop: v.crop,
      kind: v.kind,
      illustrative: v.illustrative,
      standardName: v.standardName,
      source: v.illustrative ? (v.source ?? 'ILLUSTRATIVE') : v.source,
      effectiveDate: v.effectiveDate,
      notes: v.notes,
      criteria,
      actor: user.id,
    });
    revalidatePath('/', 'layout');
    return { id };
  });
}
