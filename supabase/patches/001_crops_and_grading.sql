-- Pakka Sauda patch 001: crop catalogue and configurable grading. Owner: Workstream A.
-- Run once in the Supabase SQL editor after schema.sql, seed.sql and seed-prices.sql. Safe to re-run.
--
-- Before this patch the crop list lived in lib/crops.ts and the grading rule (size / marks / firmness -> A, B, C)
-- was hardcoded in lib/voice/understand.ts and components/farmer/GradeCard.tsx. Now both are data:
--   crops               the crop catalogue. An admin adds crops in the app (Reviewer -> Crops & grading).
--   quality_attributes  a shared library of quality attributes (size, marks, moisture %, ...). Append-only.
--   grading_profiles    a versioned grading profile per crop. Changing one publishes a new version; old versions
--                       are never edited, so a listing graded against version 1 keeps meaning version 1.
--   grading_criteria    per profile version: which attributes count, and the WORST value each grade accepts.
--   listings            + grading_profile_id, quality_values (the farmer's answers), suggested_grade (engine).
-- The grading engine itself is lib/grading.ts (pure, tested). It contains no crop names.
--
-- Every seeded profile is ILLUSTRATIVE: demo thresholds chosen for the hackathon, not an official standard and not
-- an established market specification. An 'official' profile can only be saved with the standard's name, its
-- publisher and its effective date, and never as illustrative (checked below and in lib/schemas.ts).

-- ---------------------------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------------------------

create table if not exists crops (
  id         text primary key check (id ~ '^[a-z][a-z0-9_]{1,39}$'),
  name_en    text not null check (length(name_en) between 2 and 60),
  name_ur    text not null check (length(name_ur) between 1 and 60),
  keywords   text[] not null default '{}',   -- whole words a farmer may say (Urdu, Roman Urdu, English)
  icon       text,                           -- picture key from lib/crops.ts CROP_ICON_KEYS; null = generic plant
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists quality_attributes (
  key         text primary key check (key ~ '^[a-z][a-z0-9_]{1,39}$'),
  label_en    text not null,
  label_ur    text not null,
  kind        text not null check (kind in ('choice','number')),  -- a yes/no attribute is a choice with two options
  unit        text,                                              -- number only, e.g. '%', 'kg/hl'
  better      text check (better in ('lower','higher')),         -- number only
  min_value   numeric,
  max_value   numeric,
  options     jsonb not null default '[]'::jsonb,  -- choice only, BEST FIRST: [{"value","label_en","label_ur","keywords":[]}]
  measured_by text not null default 'farmer' check (measured_by in ('farmer','inspector')),
  created_at  timestamptz not null default now(),
  check (kind <> 'choice' or jsonb_array_length(options) >= 2),
  check (kind <> 'number' or better is not null),
  check (min_value is null or max_value is null or min_value < max_value)
);

create table if not exists grading_profiles (
  id             serial primary key,
  crop_id        text not null references crops(id),
  version        int  not null check (version > 0),
  kind           text not null check (kind in ('official','market','custom')),
  illustrative   boolean not null default true,
  standard_name  text,
  source         text,
  effective_date date,
  notes          text,
  is_current     boolean not null default true,
  created_by     uuid references profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (crop_id, version),
  check (kind <> 'official' or (not illustrative and standard_name is not null and source is not null and effective_date is not null))
);
create unique index if not exists grading_profiles_one_current on grading_profiles (crop_id) where is_current;

-- limit_x = the worst value grade x accepts (a choice option value, or a number); null = no limit for that grade.
create table if not exists grading_criteria (
  profile_id    int  not null references grading_profiles(id),
  attribute_key text not null references quality_attributes(key),
  required      boolean not null default false,
  limit_a       jsonb,
  limit_b       jsonb,
  limit_c       jsonb,
  sort          int not null default 0,
  primary key (profile_id, attribute_key)
);

alter table listings add column if not exists grading_profile_id int references grading_profiles(id);
alter table listings add column if not exists quality_values jsonb;   -- {"size": "large", "marks": "some", ...}
alter table listings add column if not exists suggested_grade grade_t; -- engine suggestion; expected_grade = his choice

create index if not exists grading_profiles_crop on grading_profiles (crop_id);

alter table crops              enable row level security;
alter table quality_attributes enable row level security;
alter table grading_profiles   enable row level security;
alter table grading_criteria   enable row level security;

-- ---------------------------------------------------------------------------------------------------------------
-- History protection: published versions and attributes never change
-- ---------------------------------------------------------------------------------------------------------------

-- Only is_current may change (when a newer version is published). created_by is nulled by reset_demo().
create or replace function grading_profile_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'PROFILE_VERSION_IS_IMMUTABLE'; end if;
  if (to_jsonb(new) - 'is_current' - 'created_by') is distinct from (to_jsonb(old) - 'is_current' - 'created_by') then
    raise exception 'PROFILE_VERSION_IS_IMMUTABLE';
  end if;
  return new;
end $$;
drop trigger if exists grading_profiles_immutable on grading_profiles;
create trigger grading_profiles_immutable before update or delete on grading_profiles
  for each row execute function grading_profile_guard();

-- Criteria are written once, by publish_grading_profile(), before any listing can point at the version.
create or replace function grading_criteria_guard() returns trigger language plpgsql as $$
begin
  if tg_op <> 'INSERT' then raise exception 'PROFILE_VERSION_IS_IMMUTABLE'; end if;
  if exists (select 1 from listings where grading_profile_id = new.profile_id) then
    raise exception 'PROFILE_VERSION_IS_IMMUTABLE';
  end if;
  return new;
end $$;
drop trigger if exists grading_criteria_immutable on grading_criteria;
create trigger grading_criteria_immutable before insert or update or delete on grading_criteria
  for each row execute function grading_criteria_guard();

-- Old listings store option values of these attributes, so an attribute is never edited or removed. Add a new one.
create or replace function quality_attribute_guard() returns trigger language plpgsql as $$
begin
  raise exception 'QUALITY_ATTRIBUTE_IS_IMMUTABLE';
end $$;
drop trigger if exists quality_attributes_immutable on quality_attributes;
create trigger quality_attributes_immutable before update or delete on quality_attributes
  for each row execute function quality_attribute_guard();

-- ---------------------------------------------------------------------------------------------------------------
-- Publishing a profile version: one transaction (retire the current version, insert the new one and its criteria)
-- Called from app/actions/grading.ts via supabase.rpc('publish_grading_profile', {...}) after lib/grading.ts has
-- checked the criteria against the attribute definitions.
-- p_criteria: [{"attribute_key": "size", "required": false, "limits": {"A": "large", "B": "medium", "C": null}}, ...]
-- ---------------------------------------------------------------------------------------------------------------
create or replace function publish_grading_profile(
  p_crop text,
  p_kind text,
  p_illustrative boolean,
  p_standard_name text,
  p_source text,
  p_effective_date date,
  p_notes text,
  p_criteria jsonb,
  p_actor uuid default null
) returns int
language plpgsql as $$
declare
  v_version int;
  v_id int;
  c jsonb;
  i int := 0;
begin
  perform 1 from crops where id = p_crop for update;
  if not found then raise exception 'UNKNOWN_CROP'; end if;
  if jsonb_typeof(p_criteria) is distinct from 'array' or jsonb_array_length(p_criteria) = 0 then
    raise exception 'PROFILE_NEEDS_CRITERIA';
  end if;

  select coalesce(max(version), 0) + 1 into v_version from grading_profiles where crop_id = p_crop;
  update grading_profiles set is_current = false where crop_id = p_crop and is_current;

  insert into grading_profiles (crop_id, version, kind, illustrative, standard_name, source, effective_date, notes, created_by)
  values (p_crop, v_version, p_kind, p_illustrative, p_standard_name, p_source, p_effective_date, p_notes, p_actor)
  returning id into v_id;

  for c in select value from jsonb_array_elements(p_criteria) loop
    insert into grading_criteria (profile_id, attribute_key, required, limit_a, limit_b, limit_c, sort)
    values (
      v_id,
      c->>'attribute_key',
      coalesce((c->>'required')::boolean, false),
      nullif(c->'limits'->'A', 'null'::jsonb),
      nullif(c->'limits'->'B', 'null'::jsonb),
      nullif(c->'limits'->'C', 'null'::jsonb),
      i
    );
    i := i + 1;
  end loop;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Seed: the crops that used to be hardcoded in lib/crops.ts (icon key = crop id for these)
-- ---------------------------------------------------------------------------------------------------------------
insert into crops (id, name_en, name_ur, keywords, icon) values
  ('wheat',       'Wheat',           'گندم',  array['گندم','گیہوں','کنک','gandum','gandam','kanak','wheat'], 'wheat'),
  ('rice',        'Rice (paddy)',    'چاول',  array['چاول','چاولوں','دھان','مونجی','chawal','chawel','chaawal','dhaan','munji','rice','paddy'], 'rice'),
  ('cotton',      'Cotton (phutti)', 'کپاس',  array['کپاس','پھٹی','روئی','kapas','kapaas','phutti','phuti','cotton'], 'cotton'),
  ('sugarcane',   'Sugarcane',       'گنا',   array['گنا','گنے','کماد','ganna','gana','ganne','kamad','sugarcane'], 'sugarcane'),
  ('maize',       'Maize',           'مکئی',  array['مکئی','مکی','چھلی','makai','makki','makkai','challi','maize','corn'], 'maize'),
  ('potato',      'Potato',          'آلو',   array['آلو','الو','آلوؤں','آلوں','aloo','alu','aaloo','aalu','potato','potatoes'], 'potato'),
  ('onion',       'Onion',           'پیاز',  array['پیاز','piyaz','pyaz','payaz','piaz','onion','onions'], 'onion'),
  ('tomato',      'Tomato',          'ٹماٹر', array['ٹماٹر','ٹماٹروں','ٹماٹو','tamatar','timatar','tomato','tomatoes'], 'tomato'),
  ('garlic',      'Garlic',          'لہسن',  array['لہسن','تھوم','lehsan','lahsan','lehson','thom','garlic'], 'garlic'),
  ('chilli',      'Chilli',          'مرچ',   array['مرچ','مرچیں','مرچی','mirch','mirchi','mirchen','mirchain','chilli','chili','chillies'], 'chilli'),
  ('carrot',      'Carrot',          'گاجر',  array['گاجر','گاجریں','gajar','gajjar','carrot','carrots'], 'carrot'),
  ('peas',        'Peas',            'مٹر',   array['مٹر','matar','mattar','peas'], 'peas'),
  ('cauliflower', 'Cauliflower',     'گوبھی', array['گوبھی','گوبی','gobhi','gobi','cauliflower'], 'cauliflower'),
  ('mango',       'Mango',           'آم',    array['آم','آموں','aam','mango','mangoes'], 'mango'),
  ('kinnow',      'Kinnow',          'کینو',  array['کینو','مالٹا','مالٹے','kinno','kinnow','kino','malta','orange','oranges'], 'kinnow'),
  ('guava',       'Guava',           'امرود', array['امرود','amrood','amrud','guava'], 'guava')
on conflict (id) do nothing;

-- Listings and reference prices must name a catalogue crop from now on. NOT VALID: older rows are not re-checked.
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'listings_crop_fkey') then
    alter table listings add constraint listings_crop_fkey foreign key (crop) references crops(id) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'reference_prices_crop_fkey') then
    alter table reference_prices add constraint reference_prices_crop_fkey foreign key (crop) references crops(id) not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------------------------------------------------
-- Seed: the shared quality-attribute library. Keywords are the words the voice reader listens for
-- (lib/voice/understand.ts readQualityValues: the longest keyword heard wins, so 'داغ نہیں' beats 'داغ').
-- Farmer attributes are what a farmer can tell by eye and hand; inspector attributes need a meter or a sample.
-- ---------------------------------------------------------------------------------------------------------------
insert into quality_attributes (key, label_en, label_ur, kind, unit, better, min_value, max_value, options, measured_by) values
  ('size', 'Size', 'سائز', 'choice', null, null, null, null, $j$[
     {"value":"large","label_en":"Large","label_ur":"بڑا سائز","keywords":["بڑے","بڑا","بڑی","موٹے","موٹا","bare","bara","baray","barey","mote","large","big"]},
     {"value":"medium","label_en":"Medium","label_ur":"درمیانہ سائز","keywords":["درمیانے","درمیانہ","درمیانی","ٹھیک ٹھاک","darmiyane","darmiyana","medium","normal"]},
     {"value":"small","label_en":"Small","label_ur":"چھوٹا سائز","keywords":["چھوٹے","چھوٹا","چھوٹی","باریک","chote","chhote","chota","small"]}
   ]$j$::jsonb, 'farmer'),
  ('grain_size', 'Grain size', 'دانہ', 'choice', null, null, null, null, $j$[
     {"value":"bold","label_en":"Bold, plump grain","label_ur":"موٹا دانہ","keywords":["موٹا","موٹے","بڑا","بڑے","بھرا","mota","mote","bara","bare","bold","plump"]},
     {"value":"medium","label_en":"Medium grain","label_ur":"درمیانہ دانہ","keywords":["درمیانہ","درمیانے","ٹھیک ٹھاک","darmiyana","darmiyane","medium","normal"]},
     {"value":"thin","label_en":"Thin, shrivelled grain","label_ur":"باریک دانہ","keywords":["باریک","پتلا","پتلے","چھوٹا","چھوٹے","سکڑا","barik","patla","chota","thin","small","shrivelled"]}
   ]$j$::jsonb, 'farmer'),
  ('marks', 'Surface marks', 'داغ', 'choice', null, null, null, null, $j$[
     {"value":"none","label_en":"Clean, no marks","label_ur":"بے داغ","keywords":["بے داغ","بغیر داغ","داغ نہیں","صاف","be daagh","bedaagh","daagh nahi","saaf","clean"]},
     {"value":"some","label_en":"A few marks","label_ur":"کچھ داغ","keywords":["تھوڑے داغ","کچھ داغ","کم داغ","ہلکے داغ","thore daagh","kuch daagh","kam daagh","داغ","دھبے","daagh","dagh","spots"]},
     {"value":"many","label_en":"Many marks or cuts","label_ur":"زیادہ داغ","keywords":["زیادہ داغ","بہت داغ","داغ زیادہ","داغی","کٹے","کٹا","خراب","zyada daagh","bohat daagh","kharab","kate"]}
   ]$j$::jsonb, 'farmer'),
  ('firmness', 'Firmness', 'سختی', 'choice', null, null, null, null, $j$[
     {"value":"firm","label_en":"Firm","label_ur":"سخت","keywords":["سخت","مضبوط","sakht","firm","hard"]},
     {"value":"soft","label_en":"Soft","label_ur":"نرم","keywords":["نرم","پلپلے","ڈھیلے","naram","narm","soft"]}
   ]$j$::jsonb, 'farmer'),
  ('dryness', 'Dryness (by feel)', 'نمی', 'choice', null, null, null, null, $j$[
     {"value":"dry","label_en":"Dry","label_ur":"خشک","keywords":["سوکھا","سوکھی","سوکھے","خشک","نمی نہیں","sookha","sukha","sookhi","khushk","dry"]},
     {"value":"wet","label_en":"Damp or wet","label_ur":"گیلا","keywords":["گیلا","گیلی","گیلے","نمی","geela","geeli","geelay","wet","damp"]}
   ]$j$::jsonb, 'farmer'),
  ('decay', 'Rot or pests', 'گلن سڑن', 'choice', null, null, null, null, $j$[
     {"value":"none","label_en":"No rot or pests","label_ur":"گلن سڑن نہیں","keywords":["گلن سڑن نہیں","سڑے نہیں","کیڑا نہیں","کیڑے نہیں","بیماری نہیں","تازہ","taza","fresh"]},
     {"value":"present","label_en":"Rot or pests seen","label_ur":"گلن سڑن یا کیڑا","keywords":["گلے","گلا","سڑے","سڑا","سڑی","کیڑا","کیڑے","بیماری","sare","sara","keera","keeray","rotten","pests","disease"]}
   ]$j$::jsonb, 'farmer'),
  ('moisture_pct', 'Moisture', 'نمی (فیصد)', 'number', '%', 'lower', 0, 100, '[]'::jsonb, 'inspector'),
  ('foreign_matter_pct', 'Foreign matter', 'ملاوٹ (مٹی، کنکر)', 'number', '%', 'lower', 0, 100, '[]'::jsonb, 'inspector'),
  ('broken_pct', 'Broken grains', 'ٹوٹے دانے', 'number', '%', 'lower', 0, 100, '[]'::jsonb, 'inspector'),
  ('damaged_pct', 'Damaged produce', 'خراب مال', 'number', '%', 'lower', 0, 100, '[]'::jsonb, 'inspector'),
  ('test_weight', 'Test weight', 'دانے کا وزن', 'number', 'kg/hl', 'higher', 40, 100, '[]'::jsonb, 'inspector')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------------------------------------------
-- Seed: one ILLUSTRATIVE profile (version 1) per crop. Only runs on an empty grading_profiles table.
-- ---------------------------------------------------------------------------------------------------------------
do $$
declare
  produce jsonb := $j$[
    {"attribute_key":"size","limits":{"A":"large","B":"medium","C":"small"}},
    {"attribute_key":"marks","limits":{"A":"none","B":"some","C":"many"}},
    {"attribute_key":"firmness","limits":{"A":"firm","B":"firm","C":"soft"}},
    {"attribute_key":"decay","limits":{"A":"none","B":"none","C":"none"}},
    {"attribute_key":"damaged_pct","limits":{"A":5,"B":10,"C":20}}
  ]$j$;
  grain jsonb := $j$[
    {"attribute_key":"grain_size","limits":{"A":"bold","B":"medium","C":"thin"}},
    {"attribute_key":"dryness","limits":{"A":"dry","B":"dry","C":"wet"}},
    {"attribute_key":"decay","limits":{"A":"none","B":"none","C":"none"}},
    {"attribute_key":"moisture_pct","limits":{"A":12,"B":14,"C":16}},
    {"attribute_key":"foreign_matter_pct","limits":{"A":1,"B":2,"C":4}},
    {"attribute_key":"broken_pct","limits":{"A":2,"B":4,"C":8}}
  ]$j$;
  cotton jsonb := $j$[
    {"attribute_key":"dryness","limits":{"A":"dry","B":"dry","C":"wet"}},
    {"attribute_key":"marks","limits":{"A":"none","B":"some","C":"many"}},
    {"attribute_key":"moisture_pct","limits":{"A":8,"B":10,"C":12}},
    {"attribute_key":"foreign_matter_pct","limits":{"A":2,"B":4,"C":6}}
  ]$j$;
  cane jsonb := $j$[
    {"attribute_key":"size","limits":{"A":"large","B":"medium","C":"small"}},
    {"attribute_key":"decay","limits":{"A":"none","B":"none","C":"none"}}
  ]$j$;
  note text := 'ILLUSTRATIVE demo thresholds for the hackathon. Not an official standard or market specification.';
  c text;
begin
  if exists (select 1 from grading_profiles) then return; end if;
  foreach c in array array['potato','onion','tomato','garlic','chilli','carrot','peas','cauliflower','mango','kinnow','guava'] loop
    perform publish_grading_profile(c, 'market', true, null, 'ILLUSTRATIVE', null, note, produce);
  end loop;
  foreach c in array array['wheat','rice','maize'] loop
    perform publish_grading_profile(c, 'market', true, null, 'ILLUSTRATIVE', null, note, grain);
  end loop;
  perform publish_grading_profile('cotton', 'market', true, null, 'ILLUSTRATIVE', null, note, cotton);
  perform publish_grading_profile('sugarcane', 'market', true, null, 'ILLUSTRATIVE', null, note, cane);
end $$;
