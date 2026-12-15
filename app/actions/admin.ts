'use server';
// Pakka Sauda: admin actions. Owner: Workstream A. Signatures FROZEN (contracts-v1).
// resolveDispute (A2.5), setVerified (A3.4), resetDemo (A3.5).
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { PRICE_UNITS, toPerKg } from '@/lib/format';
import { getCrops } from '@/lib/queries';
import {
  AddReferencePriceSchema,
  IdSchema,
  ResolveDisputeSchema,
  type AddReferencePriceInput,
  type ResolveDisputeInput,
} from '@/lib/schemas';
import { requireUser } from '@/lib/session';
import { settle } from '@/lib/settle';
import { applyCancel, applyTransition, loadSauda } from '@/lib/transition';
import type { ActionResult, SaudaStatus } from '@/lib/types';
import { z } from 'zod';
import { run } from './_result';

/** Reviewer rules a grade. disputed -> agreed (recalculated) or cancelled/grade_not_accepted. */
export async function resolveDispute(input: ResolveDisputeInput): Promise<ActionResult<{ status: SaudaStatus }>> {
  return run(async () => {
    const user = await requireUser('admin');
    const v = ResolveDisputeSchema.parse(input);
    const s = await loadSauda(v.saudaId);
    if (s.weighed_kg == null) throw new Error(`BAD_TRANSITION:resolveDispute:${s.status}`);
    const r = settle(s.terms, s.weighed_kg, v.grade);
    let status: SaudaStatus;
    if (r.outcome === 'payable') {
      await applyTransition({
        saudaId: s.id,
        action: 'resolveDispute',
        actor: user,
        to: 'agreed',
        patch: {
          resolved_grade: v.grade,
          resolution_note: v.note,
          final_amount: r.finalAmount,
          platform_fee: r.fee,
          agreed_at: new Date().toISOString(),
        },
        event: 'resolved',
        payload: { grade: v.grade, final_amount: r.finalAmount },
      });
      status = 'agreed';
    } else {
      await applyCancel({ saudaId: s.id, reason: 'grade_not_accepted', actor: user, note: v.note });
      const { error } = await db().from('saudas').update({ resolved_grade: v.grade, resolution_note: v.note }).eq('id', s.id);
      if (error) throw new Error(`DB_ERROR:${error.message}`);
      status = 'cancelled';
    }
    revalidatePath('/', 'layout');
    return { status };
  });
}

export async function setVerified(profileId: string, verified: boolean): Promise<ActionResult> {
  return run(async () => {
    await requireUser('admin');
    const id = IdSchema.parse(profileId);
    const v = z.boolean().parse(verified);
    const { data, error } = await db().from('profiles').update({ verified: v }).eq('id', id).eq('role', 'wholesaler').select('id');
    if (error) throw new Error(`DB_ERROR:${error.message}`);
    if (!data || data.length === 0) throw new Error('UNKNOWN_USER');
    revalidatePath('/', 'layout');
    return null;
  });
}

/** Reviewer records an official rate (e.g. AMIS Punjab) exactly as published, with its source and date.
 *  It becomes the reference shown to farmers and buyers for that crop. Older rows are kept as history. */
export async function addReferencePrice(input: AddReferencePriceInput): Promise<ActionResult<{ id: number }>> {
  return run(async () => {
    await requireUser('admin');
    const v = AddReferencePriceSchema.parse(input);
    if (!(await getCrops()).some((c) => c.id === v.crop)) throw new Error('UNKNOWN_CROP');
    const { data, error } = await db()
      .from('reference_prices')
      .insert({
        crop: v.crop,
        market: v.market,
        price_per_kg: toPerKg(v.sourcePrice, v.sourceUnit),
        source: v.source,
        source_price: v.sourcePrice,
        source_unit: PRICE_UNITS[v.sourceUnit].label,
        source_date: v.sourceDate,
      })
      .select('id')
      .single();
    if (error) throw new Error(`DB_ERROR:${error.message}`);
    revalidatePath('/', 'layout');
    return { id: data.id as number };
  });
}

/** Calls the reset_demo() SQL function. Rehearsals only. */
export async function resetDemo(): Promise<ActionResult> {
  return run(async () => {
    await requireUser('admin');
    const { error } = await db().rpc('reset_demo');
    if (error) throw new Error(`DB_ERROR:${error.message}`);
    revalidatePath('/', 'layout');
    return null;
  });
}
