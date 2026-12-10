-- Reference data that every database file contains (AP3).
-- Factor values are NOT here: they are imported per publication in AP4.

INSERT INTO unit (code, dimension, to_base_factor) VALUES
  ('Wh',  'energy',    0.001),
  ('kWh', 'energy',    1),
  ('MWh', 'energy',    1000),
  ('GJ',  'energy',    277.7777777777778),
  ('kW',  'power',     1),
  ('l',   'volume',    1),
  ('m3',  'volume',    1000),
  ('g',   'mass',      0.001),
  ('kg',  'mass',      1),
  ('t',   'mass',      1000),
  ('km',  'distance',  1),
  ('pkm', 'passenger_transport', 1),
  ('tkm', 'freight_transport',   1),
  ('EUR', 'currency',  1),
  ('kEUR','currency',  1000),
  ('MEUR','currency',  1000000),
  ('FTE', 'count',     1),
  ('m2',  'area',      1),
  ('pcs', 'count',     1);

-- GHG Protocol classification. Scope 3: the 8 categories decided in AP1 are relevant,
-- the others are shown as "not relevant" with a reason.
INSERT INTO ghg_category (code, scope, scope3_category_no, name_key, is_relevant, not_relevant_reason_key, sort_order) VALUES
  ('s1_stationary', 1, NULL, 'ghg.s1_stationary', 1, NULL, 10),
  ('s1_mobile',     1, NULL, 'ghg.s1_mobile',     1, NULL, 11),
  ('s1_fugitive',   1, NULL, 'ghg.s1_fugitive',   1, NULL, 12),
  ('s1_process',    1, NULL, 'ghg.s1_process',    0, 'ghg.reason.s1_process', 13),
  ('s2_electricity',2, NULL, 'ghg.s2_electricity',1, NULL, 20),
  ('s2_heat',       2, NULL, 'ghg.s2_heat',       0, 'ghg.reason.s2_heat', 21),
  ('s3_c01', 3, 1,  'ghg.s3_c01', 1, NULL, 31),
  ('s3_c02', 3, 2,  'ghg.s3_c02', 0, 'ghg.reason.s3_c02', 32),
  ('s3_c03', 3, 3,  'ghg.s3_c03', 1, NULL, 33),
  ('s3_c04', 3, 4,  'ghg.s3_c04', 1, NULL, 34),
  ('s3_c05', 3, 5,  'ghg.s3_c05', 1, NULL, 35),
  ('s3_c06', 3, 6,  'ghg.s3_c06', 1, NULL, 36),
  ('s3_c07', 3, 7,  'ghg.s3_c07', 1, NULL, 37),
  ('s3_c08', 3, 8,  'ghg.s3_c08', 0, 'ghg.reason.s3_c08', 38),
  ('s3_c09', 3, 9,  'ghg.s3_c09', 1, NULL, 39),
  ('s3_c10', 3, 10, 'ghg.s3_c10', 0, 'ghg.reason.s3_c10', 40),
  ('s3_c11', 3, 11, 'ghg.s3_c11', 0, 'ghg.reason.s3_c11', 41),
  ('s3_c12', 3, 12, 'ghg.s3_c12', 1, NULL, 42),
  ('s3_c13', 3, 13, 'ghg.s3_c13', 0, 'ghg.reason.s3_c13', 43),
  ('s3_c14', 3, 14, 'ghg.s3_c14', 0, 'ghg.reason.s3_c14', 44),
  ('s3_c15', 3, 15, 'ghg.s3_c15', 0, 'ghg.reason.s3_c15', 45);

-- GWP100 values, IPCC AR6 (WG1, Table 7.15) and AR5 for comparison.
INSERT INTO gwp_value (gwp_set, gas, value) VALUES
  ('AR6', 'CO2',        1),
  ('AR6', 'CH4_fossil', 29.8),
  ('AR6', 'CH4_non_fossil', 27.0),
  ('AR6', 'N2O',        273),
  ('AR6', 'HFC-32',     771),
  ('AR6', 'HFC-125',    3740),
  ('AR6', 'HFC-134a',   1530),
  ('AR6', 'SF6',        25200),
  ('AR5', 'CO2',        1),
  ('AR5', 'CH4_fossil', 30),
  ('AR5', 'CH4_non_fossil', 28),
  ('AR5', 'N2O',        265),
  ('AR5', 'HFC-32',     677),
  ('AR5', 'HFC-125',    3170),
  ('AR5', 'HFC-134a',   1300),
  ('AR5', 'SF6',        23500);
-- Blends (R410A = 50 % HFC-32 + 50 % HFC-125, R32 = HFC-32) are resolved by the core
-- from their components, so the blend composition stays traceable.

-- Default configuration (version 2026.1)
INSERT INTO config_set (id, version, description) VALUES (1, '2026.1', 'Startkonfiguration Demonstrator 1.0');
INSERT INTO config_value (config_set_id, key, value_json) VALUES
  (1, 'gwp_set',                         '"AR6"'),
  (1, 'base_year',                       '2023'),
  (1, 'target_path_end_year',            '2030'),
  (1, 'scope2_total_method',             '"location"'),
  (1, 'internal_carbon_price_eur_per_t', '150'),
  (1, 'factor_policy',                   '"frozen_per_year"');
