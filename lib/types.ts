// Pakka Sauda: shared domain types. FROZEN after Phase 0 (contracts-v1).
// Owner: Workstream A. Other workstreams import, never edit. Need a change? Follow the contract-change protocol.
// Units: money in rupees, quantities in kg, prices in rupees PER KG. Dates are ISO strings ('2026-10-14').

export type Role = 'farmer' | 'wholesaler' | 'admin';
export type Grade = 'A' | 'B' | 'C';
export const GRADES: readonly Grade[] = ['A', 'B', 'C'];

export type ListingStatus = 'open' | 'sold' | 'cancelled';
export type BidStatus = 'pending' | 'accepted' | 'rejected' | 'withdrawn';
export type SaudaStatus =
  | 'token_due'
  | 'awaiting_collection'
  | 'collected'
  | 'disputed'
  | 'agreed'
  | 'settled'
  | 'cancelled';
export type CancelReason =
  | 'token_expired'
  | 'grade_not_accepted'
  | 'shortfall'
  | 'buyer_walked_away'
  | 'crop_loss'
  | 'farmer_sold_elsewhere'
  | 'dispute_unresolved';
export type LoadingPaidBy = 'buyer' | 'farmer';
export type TokenTo = 'farmer' | 'buyer';

export interface Profile {
  id: string;
  role: Role;
  name: string;
  name_ur: string | null;
  phone: string | null;
  district: string | null;
  business_name: string | null;
  verified: boolean;
}
export type ProfileLite = Pick<Profile, 'id' | 'name' | 'name_ur' | 'business_name' | 'verified' | 'district'>;

export interface ReferencePrice {
  id: number;
  crop: string;
  market: string;
  price_per_kg: number;
  source: string; // e.g. 'AMIS Punjab', or 'ILLUSTRATIVE' for placeholder numbers
  source_price: number | null;
  source_unit: string;
  source_date: string;
}

// ---- Crop catalogue and grading (supabase/patches/001_crops_and_grading.sql; engine in lib/grading.ts) ----

export interface Crop {
  id: string; // lowercase slug, e.g. 'potato'; what listings.crop and reference_prices.crop store
  name_en: string;
  name_ur: string;
  keywords: string[]; // whole words a farmer may say for it (Urdu, Roman Urdu, English)
  icon: string | null; // a key of CROP_ICON_KEYS (lib/crops.ts); null = generic plant picture
  active: boolean;
}
export type CropLite = Pick<Crop, 'id' | 'name_en' | 'name_ur' | 'icon'>;

export interface QualityOption {
  value: string;
  label_en: string;
  label_ur: string;
  keywords: string[];
}

export interface QualityAttribute {
  key: string;
  label_en: string;
  label_ur: string;
  kind: 'choice' | 'number'; // yes/no is a choice with two options
  unit: string | null; // number only
  better: 'lower' | 'higher' | null; // number only
  min_value: number | null;
  max_value: number | null;
  options: QualityOption[]; // choice only, BEST FIRST
  measured_by: 'farmer' | 'inspector';
}

export type QualityValue = string | number; // a choice option value, or a number
export type QualityValues = Record<string, QualityValue>; // attribute key -> value

export interface GradingCriterion {
  attribute_key: string;
  required: boolean;
  limits: Record<Grade, QualityValue | null>; // worst value each grade accepts; null = no limit
}

export type ProfileKind = 'official' | 'market' | 'custom';

export interface GradingProfile {
  id: number;
  crop_id: string;
  version: number;
  kind: ProfileKind;
  illustrative: boolean;
  standard_name: string | null;
  source: string | null;
  effective_date: string | null;
  notes: string | null;
  is_current: boolean;
  created_at: string;
  criteria: GradingCriterion[]; // in display order
}

/** A profile version with the definitions of the attributes it uses: everything the engine needs. */
export interface Grading {
  profile: GradingProfile;
  attributes: QualityAttribute[];
}

export interface Listing {
  id: string;
  farmer_id: string;
  crop: string; // a crops.id
  crop_info: CropLite; // joined in lib/queries.ts (names and picture for display)
  qty_low_kg: number;
  qty_high_kg: number;
  expected_grade: Grade;
  min_price_per_kg: number;
  ready_from: string;
  ready_to: string;
  district: string;
  village: string | null;
  voice_transcript: string | null;
  grading_profile_id: number | null; // profile version the farmer's answers were graded against
  quality_values: QualityValues | null; // the farmer's own (unverified) answers
  suggested_grade: Grade | null; // what lib/grading.ts suggested from them; expected_grade is what he chose
  status: ListingStatus;
  created_at: string;
}

export interface Bid {
  id: string;
  listing_id: string;
  wholesaler_id: string;
  price_a: number;
  price_b: number | null; // null = grade not accepted
  price_c: number | null;
  collection_date: string;
  loading_paid_by: LoadingPaidBy;
  note: string | null;
  status: BidStatus;
  created_at: string;
}

/** Frozen copy of the deal terms, written once by accept_bid() and never changed. */
export interface SaudaTerms {
  price: Record<Grade, number | null>;
  qty_low_kg: number;
  qty_high_kg: number;
  expected_grade: Grade;
  collection_date: string;
  loading_paid_by: LoadingPaidBy;
  fee_percent: number;
  token_amount: number;
}

export interface Sauda {
  id: string;
  listing_id: string;
  bid_id: string;
  farmer_id: string;
  wholesaler_id: string;
  terms: SaudaTerms;
  status: SaudaStatus;
  token_due_by: string;
  token_paid_at: string | null;
  collection_code: string | null;
  weighed_kg: number | null;
  delivered_grade: Grade | null;
  buyer_note: string | null;
  farmer_claimed_grade: Grade | null;
  dispute_reason: string | null;
  resolved_grade: Grade | null;
  resolution_note: string | null;
  final_amount: number | null;
  platform_fee: number | null;
  cancel_reason: CancelReason | null;
  token_to: TokenTo | null;
  created_at: string;
  agreed_at: string | null;
  settled_at: string | null;
  cancelled_at: string | null;
}

export type SaudaEventType =
  | 'created'
  | 'token_paid'
  | 'collected'
  | 'confirmed'
  | 'disputed'
  | 'resolved'
  | 'balance_received'
  | 'cancelled';

export interface SaudaEvent {
  id: number;
  sauda_id: string;
  actor_id: string | null;
  type: SaudaEventType;
  payload: Record<string, unknown> | null;
  created_at: string;
}

export interface Evidence {
  id: string;
  sauda_id: string;
  uploaded_by: string;
  kind: 'collection' | 'dispute';
  url: string;
  lat: number | null;
  lng: number | null;
  captured_at: string;
}

// ---- View models returned by lib/queries.ts (joins already done) ----

export interface ListingView extends Listing {
  farmer: ProfileLite;
  bid_count: number;
}

export interface BidView extends Bid {
  buyer: ProfileLite;
  listing: Listing;
}

export interface SaudaView extends Sauda {
  farmer: ProfileLite;
  buyer: ProfileLite;
  listing: Listing;
}

export interface AdminStats {
  settled_value: number; // sum of final_amount over settled saudas
  fee_revenue: number; // sum of platform_fee over settled saudas
  active_listings: number;
  by_status: Record<SaudaStatus, number>;
  open_disputes: number;
  farmers: number;
  wholesalers: number;
}

// ---- Server action results ----

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; error: string };
