-- Pakka Sauda: reference prices, one row per crop and market. Owner: Workstream D.
-- Official source: AMIS Punjab (amis.pk), the Punjab Agriculture Marketing Information Service, publishes daily
-- wholesale rates per crop and market, usually in "Rs/100Kg". It has no public API, so rates are copied by hand.
-- The easiest way: Reviewer -> Reference prices in the app. It stores the number and unit exactly as published
-- and converts to price_per_kg. You can also insert rows here:
--   e.g. published "4000" per "100 Kg"  ->  price_per_kg = 40.00
--   e.g. published "1600" per "40 Kg"   ->  price_per_kg = 40.00
-- Every row below is a PLACEHOLDER: source = 'ILLUSTRATIVE' and the UI shows that word. Never present them as real.
-- A sourced row for the same crop always takes precedence over these on every screen (lib/crops.ts pickReference).
-- Re-running this file replaces ALL reference prices, including ones entered in the app.
-- Note: the Punjab wheat procurement (support) price was Rs 3,500 per 40 kg in April 2026 (Express Tribune,
-- 15 Apr 2026). It is a seasonal floor, not today's market rate, so it is not used as a reference here.

delete from reference_prices;

insert into reference_prices (crop, market, price_per_kg, source, source_price, source_unit, source_date) values
  ('wheat',       'Lahore', 120.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('rice',        'Lahore', 100.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('cotton',      'Lahore', 215.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('sugarcane',   'Lahore',  10.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('maize',       'Lahore',  70.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('potato',      'Lahore',  50.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('potato',      'Okara',   46.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('onion',       'Lahore',  70.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('tomato',      'Lahore',  90.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('garlic',      'Lahore', 300.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('chilli',      'Lahore', 150.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('carrot',      'Lahore',  50.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('peas',        'Lahore', 120.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('cauliflower', 'Lahore',  50.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('mango',       'Lahore', 120.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('kinnow',      'Lahore',  60.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date),
  ('guava',       'Lahore',  80.00, 'ILLUSTRATIVE', null, 'REPLACE: unit as published', current_date);
