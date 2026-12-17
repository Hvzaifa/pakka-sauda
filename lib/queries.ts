// Pakka Sauda: read side. SERVER ONLY. Owner: Workstream A.
// Every function queries Supabase via db(). SIGNATURES ARE FROZEN (contracts-v1): do not change them.
// numeric columns are coerced to numbers here (mapListing / mapBid / mapSauda) so the rest of the app sees numbers.
import 'server-only';
import { cache } from 'react';
import type {
  AdminStats, Bid, BidView, Crop, CropLite, Evidence, Grade, Grading, GradingProfile, Listing, ListingView, Profile,
  ProfileLite, QualityAttribute, QualityValue, ReferencePrice, Sauda, SaudaEvent, SaudaStatus, SaudaTerms, SaudaView,
} from './types';
import { cropLite } from './crops';
import { db, toNum, toNumOrNull } from './db';

export interface ListingFilters {
  crop?: string;
  district?: string;
  grade?: Grade;
  readyBy?: string; // ISO date: listings whose ready_from <= readyBy
}

const LITE = 'id,name,name_ur,business_name,verified,district';
// pending:bids(count) + .eq('pending.status', 'pending') = the pending bid count, in the same round trip.
const LISTING_SELECT = `*, farmer:profiles(${LITE}), pending:bids(count)`;
const BID_SELECT = `*, buyer:profiles(${LITE}), listing:listings(*)`;
const SAUDA_SELECT = `*, farmer:profiles!saudas_farmer_id_fkey(${LITE}), buyer:profiles!saudas_wholesaler_id_fkey(${LITE}), listing:listings(*)`;

type Row = Record<string, unknown>;

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error && /crops|quality_attributes|grading_profiles|grading_criteria|grading_profile_id|quality_values|suggested_grade/.test(res.error.message)) {
    throw new Error(`DB_PATCH_MISSING: run supabase/patches/001_crops_and_grading.sql in the Supabase SQL editor (${res.error.message})`);
  }
  if (res.error) throw new Error(`DB_ERROR:${res.error.message}`);
  return res.data as T;
}

function mapListing(r: Row, crops: readonly CropLite[]): Listing {
  return {
    ...(r as unknown as Listing),
    crop_info: cropLite(crops, r.crop as string),
    grading_profile_id: toNumOrNull(r.grading_profile_id),
    quality_values: (r.quality_values as Listing['quality_values']) ?? null,
    suggested_grade: (r.suggested_grade as Grade | null) ?? null,
    qty_low_kg: toNum(r.qty_low_kg),
    qty_high_kg: toNum(r.qty_high_kg),
    min_price_per_kg: toNum(r.min_price_per_kg),
  };
}

function mapBid(r: Row): Bid {
  return {
    ...(r as unknown as Bid),
    price_a: toNum(r.price_a),
    price_b: toNumOrNull(r.price_b),
    price_c: toNumOrNull(r.price_c),
  };
}

function mapTerms(t: SaudaTerms): SaudaTerms {
  return {
    ...t,
    price: { A: toNumOrNull(t.price.A), B: toNumOrNull(t.price.B), C: toNumOrNull(t.price.C) },
    qty_low_kg: toNum(t.qty_low_kg),
    qty_high_kg: toNum(t.qty_high_kg),
    fee_percent: toNum(t.fee_percent),
    token_amount: toNum(t.token_amount),
  };
}

function mapSauda(r: Row): Sauda {
  return {
    ...(r as unknown as Sauda),
    terms: mapTerms(r.terms as SaudaTerms),
    weighed_kg: toNumOrNull(r.weighed_kg),
    final_amount: toNumOrNull(r.final_amount),
    platform_fee: toNumOrNull(r.platform_fee),
  };
}

const mapBidView = (r: Row, crops: readonly CropLite[]): BidView => ({
  ...mapBid(r),
  buyer: r.buyer as ProfileLite,
  listing: mapListing(r.listing as Row, crops),
});

const mapSaudaView = (r: Row, crops: readonly CropLite[]): SaudaView => ({
  ...mapSauda(r),
  farmer: r.farmer as ProfileLite,
  buyer: r.buyer as ProfileLite,
  listing: mapListing(r.listing as Row, crops),
});

// ---- Crop catalogue and grading profiles ----

/** The whole crop catalogue (inactive crops too, so old listings keep their names), by English name.
 *  Cached per request: every listing query joins names from it. */
export const getCrops = cache(async (): Promise<Crop[]> => {
  return check(await db().from('crops').select('*').order('name_en')) as Crop[];
});

const mapAttribute = (r: Row): QualityAttribute => ({
  ...(r as unknown as QualityAttribute),
  min_value: toNumOrNull(r.min_value),
  max_value: toNumOrNull(r.max_value),
  options: Array.isArray(r.options) ? (r.options as QualityAttribute['options']) : [],
});

/** The shared quality-attribute library. */
export const getQualityAttributes = cache(async (): Promise<QualityAttribute[]> => {
  const rows = check(await db().from('quality_attributes').select('*').order('created_at').order('key')) as Row[];
  return rows.map(mapAttribute);
});

// A profile version, its criteria and each criterion's attribute definition, in one round trip.
const PROFILE_SELECT = '*, criteria:grading_criteria(*, attribute:quality_attributes(*))';
const limitValue = (v: unknown): QualityValue | null => (typeof v === 'number' || typeof v === 'string' ? v : null);

function mapProfile(r: Row): GradingProfile {
  const criteria = [...((r.criteria as Row[] | null) ?? [])].sort((a, b) => toNum(a.sort) - toNum(b.sort));
  return {
    id: toNum(r.id),
    crop_id: r.crop_id as string,
    version: toNum(r.version),
    kind: r.kind as GradingProfile['kind'],
    illustrative: Boolean(r.illustrative),
    standard_name: (r.standard_name as string | null) ?? null,
    source: (r.source as string | null) ?? null,
    effective_date: (r.effective_date as string | null) ?? null,
    notes: (r.notes as string | null) ?? null,
    is_current: Boolean(r.is_current),
    created_at: r.created_at as string,
    criteria: criteria.map((c) => ({
      attribute_key: c.attribute_key as string,
      required: Boolean(c.required),
      limits: { A: limitValue(c.limit_a), B: limitValue(c.limit_b), C: limitValue(c.limit_c) },
    })),
  };
}

/** Profile row (selected with PROFILE_SELECT) -> the profile and its attribute definitions, in criteria order. */
function toGrading(r: Row): Grading {
  const profile = mapProfile(r);
  const byKey = new Map(
    ((r.criteria as Row[] | null) ?? []).flatMap((c) => (c.attribute ? [[c.attribute_key as string, mapAttribute(c.attribute as Row)] as const] : [])),
  );
  return { profile, attributes: profile.criteria.flatMap((c) => byKey.get(c.attribute_key) ?? []) };
}

/** Every profile version ever published (history included), newest version first per crop. */
export async function getGradingProfiles(): Promise<GradingProfile[]> {
  const rows = check(await db().from('grading_profiles').select(PROFILE_SELECT).order('crop_id').order('version', { ascending: false })) as Row[];
  return rows.map(mapProfile);
}
/** The current profile of every crop that has one, keyed by crop id. */
export async function getCurrentGradings(): Promise<Record<string, Grading>> {
  const rows = check(await db().from('grading_profiles').select(PROFILE_SELECT).eq('is_current', true)) as Row[];
  return Object.fromEntries(rows.map((r) => [r.crop_id as string, toGrading(r)]));
}
export async function getCurrentGrading(cropId: string): Promise<Grading | null> {
  const row = check(
    await db().from('grading_profiles').select(PROFILE_SELECT).eq('crop_id', cropId).eq('is_current', true).maybeSingle(),
  ) as Row | null;
  return row ? toGrading(row) : null;
}
/** One profile version (current or historical). */
export async function getGrading(profileId: number): Promise<Grading | null> {
  const row = check(await db().from('grading_profiles').select(PROFILE_SELECT).eq('id', profileId).maybeSingle()) as Row | null;
  return row ? toGrading(row) : null;
}
/** The version a listing was graded against. Listings made before grading existed use the crop's current profile. */
export async function getGradingForListing(l: Pick<Listing, 'crop' | 'grading_profile_id'>): Promise<Grading | null> {
  return l.grading_profile_id != null ? getGrading(l.grading_profile_id) : getCurrentGrading(l.crop);
}

type DbResult = { data: unknown; error: { message: string } | null };

/** Runs a LISTING_SELECT query alongside the (cached) crop catalogue, so a listing page costs one round trip. */
async function listingViews(query: PromiseLike<DbResult>): Promise<ListingView[]> {
  const [res, crops] = await Promise.all([query, getCrops()]);
  const data = check(res);
  const rows = (Array.isArray(data) ? data : data ? [data] : []) as Row[];
  return rows.map(({ pending, ...r }) => ({
    ...mapListing(r, crops),
    farmer: r.farmer as ProfileLite,
    bid_count: toNum((pending as Array<{ count: number }> | null)?.[0]?.count ?? 0),
  }));
}

const ROLE_ORDER: Record<Profile['role'], number> = { farmer: 0, wholesaler: 1, admin: 2 };

export async function getProfiles(): Promise<Profile[]> {
  const rows = check(await db().from('profiles').select('*').order('id')) as Profile[];
  return rows.sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);
}
/** Cached per request: the layout and the page both look up the signed-in user, but only one query runs. */
export const getProfile = cache(async (id: string): Promise<Profile | null> => {
  return check(await db().from('profiles').select('*').eq('id', id).maybeSingle()) as Profile | null;
});
export async function getWholesalers(): Promise<Profile[]> {
  return check(await db().from('profiles').select('*').eq('role', 'wholesaler').order('id')) as Profile[];
}
/** Reference prices, optionally for one crop. Every row ever entered; use latestReferencePrices / pickReference
 *  from lib/crops.ts to choose what to show, and cropLite(await getCrops(), p.crop) for the name. */
export async function getReferencePrices(crop?: string): Promise<ReferencePrice[]> {
  let q = db().from('reference_prices').select('*');
  if (crop) q = q.eq('crop', crop);
  const rows = check(await q.order('source_date', { ascending: false }).order('id', { ascending: false })) as Row[];
  return rows
    .map((r) => ({ ...(r as unknown as ReferencePrice), price_per_kg: toNum(r.price_per_kg), source_price: toNumOrNull(r.source_price) }))
    .sort((a, b) => (a.market === 'Lahore' ? -1 : b.market === 'Lahore' ? 1 : 0));
}
/** Open listings, newest first. */
export async function getOpenListings(filters: ListingFilters = {}): Promise<ListingView[]> {
  let q = db().from('listings').select(LISTING_SELECT).eq('pending.status', 'pending').eq('status', 'open');
  if (filters.crop) q = q.eq('crop', filters.crop);
  if (filters.district) q = q.eq('district', filters.district);
  if (filters.grade) q = q.eq('expected_grade', filters.grade);
  if (filters.readyBy) q = q.lte('ready_from', filters.readyBy);
  return listingViews(q.order('created_at', { ascending: false }));
}
export async function getListing(id: string): Promise<ListingView | null> {
  const views = await listingViews(db().from('listings').select(LISTING_SELECT).eq('pending.status', 'pending').eq('id', id).maybeSingle());
  return views[0] ?? null;
}
/** All of one farmer's listings (any status), newest first. */
export async function getMyListings(farmerId: string): Promise<ListingView[]> {
  return listingViews(
    db().from('listings').select(LISTING_SELECT).eq('pending.status', 'pending').eq('farmer_id', farmerId).order('created_at', { ascending: false }),
  );
}
/** Pending bids on the farmer's OPEN listings: the F8 offers screen. Highest grade-A price first. */
export async function getOffersForFarmer(farmerId: string): Promise<BidView[]> {
  const [res, crops] = await Promise.all([
    db()
      .from('bids')
      .select(`*, buyer:profiles(${LITE}), listing:listings!inner(*)`)
      .eq('status', 'pending')
      .eq('listing.farmer_id', farmerId)
      .eq('listing.status', 'open'),
    getCrops(),
  ]);
  return (check(res) as Row[]).map((r) => mapBidView(r, crops)).sort((a, b) => b.price_a - a.price_a);
}
export async function getBidsForListing(listingId: string): Promise<BidView[]> {
  const [res, crops] = await Promise.all([
    db().from('bids').select(BID_SELECT).eq('listing_id', listingId).order('created_at', { ascending: false }),
    getCrops(),
  ]);
  return (check(res) as Row[]).map((r) => mapBidView(r, crops));
}
export async function getMyBids(wholesalerId: string): Promise<BidView[]> {
  const [res, crops] = await Promise.all([
    db().from('bids').select(BID_SELECT).eq('wholesaler_id', wholesalerId).order('created_at', { ascending: false }),
    getCrops(),
  ]);
  return (check(res) as Row[]).map((r) => mapBidView(r, crops));
}
/** Saudas where the user is the farmer or the buyer (admin: all). Newest first. */
export async function getSaudasForUser(user: Profile): Promise<SaudaView[]> {
  let q = db().from('saudas').select(SAUDA_SELECT);
  if (user.role === 'farmer') q = q.eq('farmer_id', user.id);
  if (user.role === 'wholesaler') q = q.eq('wholesaler_id', user.id);
  const [res, crops] = await Promise.all([q.order('created_at', { ascending: false }), getCrops()]);
  return (check(res) as Row[]).map((r) => mapSaudaView(r, crops));
}
export async function getSauda(id: string): Promise<SaudaView | null> {
  const [res, crops] = await Promise.all([db().from('saudas').select(SAUDA_SELECT).eq('id', id).maybeSingle(), getCrops()]);
  const row = check(res) as Row | null;
  return row ? mapSaudaView(row, crops) : null;
}
/** Oldest first, for timelines. */
export async function getSaudaEvents(saudaId: string): Promise<SaudaEvent[]> {
  return check(
    await db().from('sauda_events').select('*').eq('sauda_id', saudaId).order('created_at').order('id'),
  ) as SaudaEvent[];
}
export async function getEvidence(saudaId: string): Promise<Evidence[]> {
  const rows = check(await db().from('evidence').select('*').eq('sauda_id', saudaId).order('captured_at')) as Row[];
  return rows.map((r) => ({ ...(r as unknown as Evidence), lat: toNumOrNull(r.lat), lng: toNumOrNull(r.lng) }));
}
export async function getDisputes(): Promise<SaudaView[]> {
  const [res, crops] = await Promise.all([db().from('saudas').select(SAUDA_SELECT).eq('status', 'disputed').order('created_at'), getCrops()]);
  return (check(res) as Row[]).map((r) => mapSaudaView(r, crops));
}
export async function getAdminStats(): Promise<AdminStats> {
  const [saudas, profiles, active] = await Promise.all([
    db().from('saudas').select('status, final_amount, platform_fee'),
    db().from('profiles').select('role'),
    db().from('listings').select('id', { count: 'exact', head: true }).eq('status', 'open'),
  ]);
  const rows = check(saudas) as Row[];
  const roles = check(profiles) as Row[];
  if (active.error) throw new Error(`DB_ERROR:${active.error.message}`);
  const by_status: Record<SaudaStatus, number> = {
    token_due: 0, awaiting_collection: 0, collected: 0, disputed: 0, agreed: 0, settled: 0, cancelled: 0,
  };
  let settled_value = 0;
  let fee_revenue = 0;
  for (const r of rows) {
    const status = r.status as SaudaStatus;
    by_status[status] += 1;
    if (status === 'settled') {
      settled_value += toNum(r.final_amount ?? 0);
      fee_revenue += toNum(r.platform_fee ?? 0);
    }
  }
  return {
    settled_value,
    fee_revenue,
    active_listings: active.count ?? 0,
    by_status,
    open_disputes: by_status.disputed,
    farmers: roles.filter((r) => r.role === 'farmer').length,
    wholesalers: roles.filter((r) => r.role === 'wholesaler').length,
  };
}
