// Pakka Sauda: typed demo data that mirrors supabase/seed.sql (same IDs, same numbers).
// Used by the Phase 0 stubs in lib/queries.ts so UI work can start before the database is wired.
// Also handy in tests. Owner: Workstream A. If seed.sql changes, update this file in the same commit.
import type {
  AdminStats,
  BidView,
  Crop,
  Grading,
  GradingCriterion,
  Listing,
  ListingView,
  Profile,
  ProfileLite,
  QualityAttribute,
  ReferencePrice,
  SaudaView,
} from './types';
import { DEMO_IDS as ID } from './config';
import { cropLite } from './crops';

// ---- Crop catalogue and grading: mirrors supabase/patches/001_crops_and_grading.sql ----

const C = (id: string, name_en: string, name_ur: string, keywords: string[]): Crop => ({ id, name_en, name_ur, keywords, icon: id, active: true });
export const crops: Crop[] = [
  C('wheat', 'Wheat', 'گندم', ['گندم', 'گیہوں', 'کنک', 'gandum', 'gandam', 'kanak', 'wheat']),
  C('rice', 'Rice (paddy)', 'چاول', ['چاول', 'چاولوں', 'دھان', 'مونجی', 'chawal', 'chawel', 'chaawal', 'dhaan', 'munji', 'rice', 'paddy']),
  C('cotton', 'Cotton (phutti)', 'کپاس', ['کپاس', 'پھٹی', 'روئی', 'kapas', 'kapaas', 'phutti', 'phuti', 'cotton']),
  C('sugarcane', 'Sugarcane', 'گنا', ['گنا', 'گنے', 'کماد', 'ganna', 'gana', 'ganne', 'kamad', 'sugarcane']),
  C('maize', 'Maize', 'مکئی', ['مکئی', 'مکی', 'چھلی', 'makai', 'makki', 'makkai', 'challi', 'maize', 'corn']),
  C('potato', 'Potato', 'آلو', ['آلو', 'الو', 'آلوؤں', 'آلوں', 'aloo', 'alu', 'aaloo', 'aalu', 'potato', 'potatoes']),
  C('onion', 'Onion', 'پیاز', ['پیاز', 'piyaz', 'pyaz', 'payaz', 'piaz', 'onion', 'onions']),
  C('tomato', 'Tomato', 'ٹماٹر', ['ٹماٹر', 'ٹماٹروں', 'ٹماٹو', 'tamatar', 'timatar', 'tomato', 'tomatoes']),
  C('garlic', 'Garlic', 'لہسن', ['لہسن', 'تھوم', 'lehsan', 'lahsan', 'lehson', 'thom', 'garlic']),
  C('chilli', 'Chilli', 'مرچ', ['مرچ', 'مرچیں', 'مرچی', 'mirch', 'mirchi', 'mirchen', 'mirchain', 'chilli', 'chili', 'chillies']),
  C('carrot', 'Carrot', 'گاجر', ['گاجر', 'گاجریں', 'gajar', 'gajjar', 'carrot', 'carrots']),
  C('peas', 'Peas', 'مٹر', ['مٹر', 'matar', 'mattar', 'peas']),
  C('cauliflower', 'Cauliflower', 'گوبھی', ['گوبھی', 'گوبی', 'gobhi', 'gobi', 'cauliflower']),
  C('mango', 'Mango', 'آم', ['آم', 'آموں', 'aam', 'mango', 'mangoes']),
  C('kinnow', 'Kinnow', 'کینو', ['کینو', 'مالٹا', 'مالٹے', 'kinno', 'kinnow', 'kino', 'malta', 'orange', 'oranges']),
  C('guava', 'Guava', 'امرود', ['امرود', 'amrood', 'amrud', 'guava']),
];

const choice = (key: string, label_en: string, label_ur: string, options: QualityAttribute['options']): QualityAttribute => ({
  key, label_en, label_ur, kind: 'choice', unit: null, better: null, min_value: null, max_value: null, options, measured_by: 'farmer',
});
const pct = (key: string, label_en: string, label_ur: string): QualityAttribute => ({
  key, label_en, label_ur, kind: 'number', unit: '%', better: 'lower', min_value: 0, max_value: 100, options: [], measured_by: 'inspector',
});
export const qualityAttributes: QualityAttribute[] = [
  choice('size', 'Size', 'سائز', [
    { value: 'large', label_en: 'Large', label_ur: 'بڑا سائز', keywords: ['بڑے', 'بڑا', 'بڑی', 'موٹے', 'موٹا', 'bare', 'bara', 'baray', 'barey', 'mote', 'large', 'big'] },
    { value: 'medium', label_en: 'Medium', label_ur: 'درمیانہ سائز', keywords: ['درمیانے', 'درمیانہ', 'درمیانی', 'ٹھیک ٹھاک', 'darmiyane', 'darmiyana', 'medium', 'normal'] },
    { value: 'small', label_en: 'Small', label_ur: 'چھوٹا سائز', keywords: ['چھوٹے', 'چھوٹا', 'چھوٹی', 'باریک', 'chote', 'chhote', 'chota', 'small'] },
  ]),
  choice('grain_size', 'Grain size', 'دانہ', [
    { value: 'bold', label_en: 'Bold, plump grain', label_ur: 'موٹا دانہ', keywords: ['موٹا', 'موٹے', 'بڑا', 'بڑے', 'بھرا', 'mota', 'mote', 'bara', 'bare', 'bold', 'plump'] },
    { value: 'medium', label_en: 'Medium grain', label_ur: 'درمیانہ دانہ', keywords: ['درمیانہ', 'درمیانے', 'ٹھیک ٹھاک', 'darmiyana', 'darmiyane', 'medium', 'normal'] },
    { value: 'thin', label_en: 'Thin, shrivelled grain', label_ur: 'باریک دانہ', keywords: ['باریک', 'پتلا', 'پتلے', 'چھوٹا', 'چھوٹے', 'سکڑا', 'barik', 'patla', 'chota', 'thin', 'small', 'shrivelled'] },
  ]),
  choice('marks', 'Surface marks', 'داغ', [
    { value: 'none', label_en: 'Clean, no marks', label_ur: 'بے داغ', keywords: ['بے داغ', 'بغیر داغ', 'داغ نہیں', 'صاف', 'be daagh', 'bedaagh', 'daagh nahi', 'saaf', 'clean'] },
    { value: 'some', label_en: 'A few marks', label_ur: 'کچھ داغ', keywords: ['تھوڑے داغ', 'کچھ داغ', 'کم داغ', 'ہلکے داغ', 'thore daagh', 'kuch daagh', 'kam daagh', 'داغ', 'دھبے', 'daagh', 'dagh', 'spots'] },
    { value: 'many', label_en: 'Many marks or cuts', label_ur: 'زیادہ داغ', keywords: ['زیادہ داغ', 'بہت داغ', 'داغ زیادہ', 'داغی', 'کٹے', 'کٹا', 'خراب', 'zyada daagh', 'bohat daagh', 'kharab', 'kate'] },
  ]),
  choice('firmness', 'Firmness', 'سختی', [
    { value: 'firm', label_en: 'Firm', label_ur: 'سخت', keywords: ['سخت', 'مضبوط', 'sakht', 'firm', 'hard'] },
    { value: 'soft', label_en: 'Soft', label_ur: 'نرم', keywords: ['نرم', 'پلپلے', 'ڈھیلے', 'naram', 'narm', 'soft'] },
  ]),
  choice('dryness', 'Dryness (by feel)', 'نمی', [
    { value: 'dry', label_en: 'Dry', label_ur: 'خشک', keywords: ['سوکھا', 'سوکھی', 'سوکھے', 'خشک', 'نمی نہیں', 'sookha', 'sukha', 'sookhi', 'khushk', 'dry'] },
    { value: 'wet', label_en: 'Damp or wet', label_ur: 'گیلا', keywords: ['گیلا', 'گیلی', 'گیلے', 'نمی', 'geela', 'geeli', 'geelay', 'wet', 'damp'] },
  ]),
  choice('decay', 'Rot or pests', 'گلن سڑن', [
    { value: 'none', label_en: 'No rot or pests', label_ur: 'گلن سڑن نہیں', keywords: ['گلن سڑن نہیں', 'سڑے نہیں', 'کیڑا نہیں', 'کیڑے نہیں', 'بیماری نہیں', 'تازہ', 'taza', 'fresh'] },
    { value: 'present', label_en: 'Rot or pests seen', label_ur: 'گلن سڑن یا کیڑا', keywords: ['گلے', 'گلا', 'سڑے', 'سڑا', 'سڑی', 'کیڑا', 'کیڑے', 'بیماری', 'sare', 'sara', 'keera', 'keeray', 'rotten', 'pests', 'disease'] },
  ]),
  pct('moisture_pct', 'Moisture', 'نمی (فیصد)'),
  pct('foreign_matter_pct', 'Foreign matter', 'ملاوٹ (مٹی، کنکر)'),
  pct('broken_pct', 'Broken grains', 'ٹوٹے دانے'),
  pct('damaged_pct', 'Damaged produce', 'خراب مال'),
  { key: 'test_weight', label_en: 'Test weight', label_ur: 'دانے کا وزن', kind: 'number', unit: 'kg/hl', better: 'higher', min_value: 40, max_value: 100, options: [], measured_by: 'inspector' },
];

const crit = (attribute_key: string, A: string | number, B: string | number, C: string | number): GradingCriterion => ({
  attribute_key, required: false, limits: { A, B, C },
});
const PRODUCE = [crit('size', 'large', 'medium', 'small'), crit('marks', 'none', 'some', 'many'), crit('firmness', 'firm', 'firm', 'soft'), crit('decay', 'none', 'none', 'none'), crit('damaged_pct', 5, 10, 20)];
const GRAIN = [crit('grain_size', 'bold', 'medium', 'thin'), crit('dryness', 'dry', 'dry', 'wet'), crit('decay', 'none', 'none', 'none'), crit('moisture_pct', 12, 14, 16), crit('foreign_matter_pct', 1, 2, 4), crit('broken_pct', 2, 4, 8)];

function grading(id: number, crop_id: string, criteria: GradingCriterion[]): Grading {
  const keys = new Set(criteria.map((c) => c.attribute_key));
  return {
    profile: {
      id, crop_id, version: 1, kind: 'market', illustrative: true, standard_name: null, source: 'ILLUSTRATIVE', effective_date: null,
      notes: 'ILLUSTRATIVE demo thresholds for the hackathon. Not an official standard or market specification.', is_current: true,
      created_at: '2026-10-01T00:00:00.000Z', criteria,
    },
    attributes: qualityAttributes.filter((a) => keys.has(a.key)),
  };
}
/** Current grading per crop id (the potato and onion produce profile, the wheat grain profile). */
export const gradings: Record<string, Grading> = {
  potato: grading(1, 'potato', PRODUCE),
  onion: grading(2, 'onion', PRODUCE),
  wheat: grading(12, 'wheat', GRAIN),
};

const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};
const ago = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

export const profiles: Profile[] = [
  { id: ID.rashid, role: 'farmer', name: 'Rashid', name_ur: 'راشد', phone: '0300-0000101', district: 'Okara', business_name: null, verified: true },
  { id: ID.naseem, role: 'farmer', name: 'Naseem Bibi', name_ur: 'نسیم بی بی', phone: '0300-0000102', district: 'Okara', business_name: null, verified: true },
  { id: ID.akram, role: 'farmer', name: 'Akram', name_ur: 'اکرم', phone: '0300-0000103', district: 'Okara', business_name: null, verified: true },
  { id: ID.imran, role: 'wholesaler', name: 'Imran', name_ur: 'عمران', phone: '0300-0000201', district: 'Lahore', business_name: 'Imran Traders', verified: true },
  { id: ID.lahoreFresh, role: 'wholesaler', name: 'Bilal', name_ur: 'بلال', phone: '0300-0000202', district: 'Lahore', business_name: 'Lahore Fresh', verified: true },
  { id: ID.pakAgro, role: 'wholesaler', name: 'Kashif', name_ur: 'کاشف', phone: '0300-0000203', district: 'Lahore', business_name: 'Pak Agro Buyers', verified: false },
  { id: ID.reviewer, role: 'admin', name: 'Reviewer', name_ur: 'جائزہ کار', phone: null, district: null, business_name: null, verified: true },
];

export const lite = (id: string): ProfileLite => {
  const p = profiles.find((x) => x.id === id)!;
  return { id: p.id, name: p.name, name_ur: p.name_ur, business_name: p.business_name, verified: p.verified, district: p.district };
};

export const referencePrices: ReferencePrice[] = [
  { id: 1, crop: 'potato', market: 'Lahore', price_per_kg: 50, source: 'ILLUSTRATIVE', source_price: null, source_unit: 'REPLACE: unit as published', source_date: day(0) },
  { id: 2, crop: 'onion', market: 'Lahore', price_per_kg: 70, source: 'ILLUSTRATIVE', source_price: null, source_unit: 'REPLACE: unit as published', source_date: day(0) },
  { id: 3, crop: 'wheat', market: 'Lahore', price_per_kg: 120, source: 'ILLUSTRATIVE', source_price: null, source_unit: 'REPLACE: unit as published', source_date: day(0) },
];

type ListingSeed = Omit<Listing, 'village' | 'voice_transcript' | 'crop_info' | 'grading_profile_id' | 'quality_values' | 'suggested_grade'>;
const L = (x: ListingSeed): Listing => ({
  village: null, voice_transcript: null, grading_profile_id: null, quality_values: null, suggested_grade: null, crop_info: cropLite(crops, x.crop), ...x,
});

export const listingsRaw: Listing[] = [
  L({ id: '00000000-0000-4000-8000-000000001001', crop: 'potato', farmer_id: ID.rashid, qty_low_kg: 8000, qty_high_kg: 9000, expected_grade: 'A', min_price_per_kg: 38, ready_from: day(-6), ready_to: day(-1), district: 'Okara', status: 'sold', created_at: ago(192) }),
  L({ id: '00000000-0000-4000-8000-000000001002', crop: 'onion', farmer_id: ID.naseem, qty_low_kg: 6000, qty_high_kg: 7000, expected_grade: 'A', min_price_per_kg: 55, ready_from: day(3), ready_to: day(7), district: 'Okara', status: 'open', created_at: ago(24) }),
  L({ id: '00000000-0000-4000-8000-000000001003', crop: 'potato', farmer_id: ID.naseem, qty_low_kg: 5000, qty_high_kg: 5500, expected_grade: 'A', min_price_per_kg: 37, ready_from: day(-12), ready_to: day(-8), district: 'Okara', status: 'sold', created_at: ago(336) }),
  L({ id: '00000000-0000-4000-8000-000000001004', crop: 'wheat', farmer_id: ID.akram, qty_low_kg: 12000, qty_high_kg: 14000, expected_grade: 'B', min_price_per_kg: 110, ready_from: day(7), ready_to: day(14), district: 'Okara', status: 'open', created_at: ago(2) }),
];

const bidCount: Record<string, number> = {
  '00000000-0000-4000-8000-000000001001': 2,
  '00000000-0000-4000-8000-000000001002': 1,
  '00000000-0000-4000-8000-000000001003': 1,
  '00000000-0000-4000-8000-000000001004': 1,
};

export const listings: ListingView[] = listingsRaw.map((l) => ({ ...l, farmer: lite(l.farmer_id), bid_count: bidCount[l.id] ?? 0 }));
const listingById = (id: string) => listingsRaw.find((l) => l.id === id)!;

export const bids: BidView[] = [
  { id: '00000000-0000-4000-8000-000000002001', listing_id: '00000000-0000-4000-8000-000000001001', wholesaler_id: ID.imran, price_a: 45, price_b: 39, price_c: 30, collection_date: day(-1), loading_paid_by: 'buyer', note: null, status: 'accepted', created_at: ago(168) },
  { id: '00000000-0000-4000-8000-000000002002', listing_id: '00000000-0000-4000-8000-000000001001', wholesaler_id: ID.lahoreFresh, price_a: 44, price_b: 40, price_c: 32, collection_date: day(-1), loading_paid_by: 'buyer', note: null, status: 'rejected', created_at: ago(168) },
  { id: '00000000-0000-4000-8000-000000002003', listing_id: '00000000-0000-4000-8000-000000001002', wholesaler_id: ID.lahoreFresh, price_a: 62, price_b: 55, price_c: null, collection_date: day(5), loading_paid_by: 'buyer', note: 'Can collect on day 5', status: 'pending', created_at: ago(20) },
  { id: '00000000-0000-4000-8000-000000002004', listing_id: '00000000-0000-4000-8000-000000001003', wholesaler_id: ID.lahoreFresh, price_a: 44, price_b: 38, price_c: null, collection_date: day(-8), loading_paid_by: 'buyer', note: null, status: 'accepted', created_at: ago(312) },
  { id: '00000000-0000-4000-8000-000000002005', listing_id: '00000000-0000-4000-8000-000000001004', wholesaler_id: ID.imran, price_a: 125, price_b: 115, price_c: 100, collection_date: day(10), loading_paid_by: 'farmer', note: null, status: 'pending', created_at: ago(1) },
].map((b) => ({ ...(b as Omit<BidView, 'buyer' | 'listing'>), buyer: lite(b.wholesaler_id), listing: listingById(b.listing_id) }));

const saudaBase = {
  collection_code: null,
  weighed_kg: null,
  delivered_grade: null,
  buyer_note: null,
  farmer_claimed_grade: null,
  dispute_reason: null,
  resolved_grade: null,
  resolution_note: null,
  final_amount: null,
  platform_fee: null,
  cancel_reason: null,
  token_to: null,
  agreed_at: null,
  settled_at: null,
  cancelled_at: null,
} as const;

export const saudas: SaudaView[] = [
  {
    ...saudaBase,
    id: ID.disputeSauda,
    listing_id: '00000000-0000-4000-8000-000000001001',
    bid_id: '00000000-0000-4000-8000-000000002001',
    farmer_id: ID.rashid,
    wholesaler_id: ID.imran,
    terms: { price: { A: 45, B: 39, C: 30 }, qty_low_kg: 8000, qty_high_kg: 9000, expected_grade: 'A', collection_date: day(-1), loading_paid_by: 'buyer', fee_percent: 1, token_amount: 38250 },
    status: 'collected',
    token_due_by: ago(168),
    token_paid_at: ago(168),
    collection_code: '4821',
    weighed_kg: 8000,
    delivered_grade: 'C',
    buyer_note: 'Many small and cut tubers',
    final_amount: 240000,
    platform_fee: 2400,
    created_at: ago(168),
    farmer: lite(ID.rashid),
    buyer: lite(ID.imran),
    listing: listingById('00000000-0000-4000-8000-000000001001'),
  },
  {
    ...saudaBase,
    id: ID.settledSauda,
    listing_id: '00000000-0000-4000-8000-000000001003',
    bid_id: '00000000-0000-4000-8000-000000002004',
    farmer_id: ID.naseem,
    wholesaler_id: ID.lahoreFresh,
    terms: { price: { A: 44, B: 38, C: null }, qty_low_kg: 5000, qty_high_kg: 5500, expected_grade: 'A', collection_date: day(-8), loading_paid_by: 'buyer', fee_percent: 1, token_amount: 23100 },
    status: 'settled',
    token_due_by: ago(312),
    token_paid_at: ago(312),
    collection_code: '1937',
    weighed_kg: 5200,
    delivered_grade: 'A',
    final_amount: 228800,
    platform_fee: 2288,
    created_at: ago(312),
    agreed_at: ago(192),
    settled_at: ago(192),
    farmer: lite(ID.naseem),
    buyer: lite(ID.lahoreFresh),
    listing: listingById('00000000-0000-4000-8000-000000001003'),
  },
];

export const adminStats: AdminStats = {
  settled_value: 228800,
  fee_revenue: 2288,
  active_listings: 2,
  by_status: { token_due: 0, awaiting_collection: 0, collected: 1, disputed: 0, agreed: 0, settled: 1, cancelled: 0 },
  open_disputes: 0,
  farmers: 3,
  wholesalers: 3,
};
