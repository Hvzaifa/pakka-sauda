'use server';
// Pakka Sauda: listing actions. Owner: Workstream A. Signatures FROZEN (contracts-v1).
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { evaluate, validateValues } from '@/lib/grading';
import { getCrops, getCurrentGrading } from '@/lib/queries';
import { CreateListingSchema, IdSchema, type CreateListingInput } from '@/lib/schemas';
import { requireUser } from '@/lib/session';
import type { ActionResult, Grade, QualityValues } from '@/lib/types';
import { run } from './_result';

/** Farmer creates a listing for any active catalogue crop; district = the farmer's district. Returns the id.
 *  His quality answers are checked against the crop's current grading profile and graded here on the server (the
 *  browser's suggestion is never trusted). They stay his unverified declaration: the buyer grades at collection. */
export async function createListing(input: CreateListingInput): Promise<ActionResult<{ id: string }>> {
  return run(async () => {
    const user = await requireUser('farmer');
    const v = CreateListingSchema.parse(input);
    const crop = (await getCrops()).find((c) => c.id === v.crop);
    if (!crop || !crop.active) throw new Error('UNKNOWN_CROP');

    const grading = await getCurrentGrading(crop.id);
    let qualityValues: QualityValues | null = null;
    let suggestedGrade: Grade | null = null;
    if (grading && v.qualityValues && Object.keys(v.qualityValues).length > 0) {
      const errors = validateValues(grading, v.qualityValues, 'farmer');
      if (errors.length > 0) throw new Error(`BAD_QUALITY_VALUE:${errors[0]}`);
      qualityValues = v.qualityValues;
      suggestedGrade = evaluate(grading, qualityValues, 'farmer').grade;
    }

    const { data, error } = await db()
      .from('listings')
      .insert({
        farmer_id: user.id,
        crop: crop.id,
        grading_profile_id: grading?.profile.id ?? null,
        quality_values: qualityValues,
        suggested_grade: suggestedGrade,
        qty_low_kg: v.qtyLowKg,
        qty_high_kg: v.qtyHighKg,
        expected_grade: v.expectedGrade,
        min_price_per_kg: v.minPricePerKg,
        ready_from: v.readyFrom,
        ready_to: v.readyTo,
        district: user.district ?? 'Punjab', // ASSUMPTION: a farmer profile without a district is shown as Punjab
        voice_transcript: v.voiceTranscript ?? null,
      })
      .select('id')
      .single();
    if (error) throw new Error(`DB_ERROR:${error.message}`);
    revalidatePath('/', 'layout');
    return { id: data.id as string };
  });
}

/** Farmer withdraws an open listing (P1). Pending bids become 'rejected'. */
export async function cancelListing(listingId: string): Promise<ActionResult> {
  return run(async () => {
    const user = await requireUser('farmer');
    const id = IdSchema.parse(listingId);
    const { data: l, error: le } = await db().from('listings').select('farmer_id, status').eq('id', id).maybeSingle();
    if (le) throw new Error(`DB_ERROR:${le.message}`);
    if (!l || l.farmer_id !== user.id) throw new Error('NOT_YOUR_LISTING');
    const { data, error } = await db().from('listings').update({ status: 'cancelled' }).eq('id', id).eq('status', 'open').select('id');
    if (error) throw new Error(`DB_ERROR:${error.message}`);
    if (!data || data.length === 0) throw new Error('LISTING_NOT_OPEN');
    const { error: be } = await db().from('bids').update({ status: 'rejected' }).eq('listing_id', id).eq('status', 'pending');
    if (be) throw new Error(`DB_ERROR:${be.message}`);
    revalidatePath('/', 'layout');
    return null;
  });
}
