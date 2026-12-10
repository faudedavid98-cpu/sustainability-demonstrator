-- Scope 3 prices (2026-12-10): unit prices for purchased material, freight,
-- business travel, waste disposal and scrap revenue, so that the Euro view
-- shows real costs for Scope 3 as well. SQLite cannot change a CHECK
-- constraint, so the price table is rebuilt with the extended kind list.

UPDATE schema_meta SET value = '5' WHERE key = 'schema_version';

PRAGMA foreign_keys = OFF;

CREATE TABLE price_new (
  id            INTEGER PRIMARY KEY,
  kind          TEXT NOT NULL CHECK (kind IN ('energy_work','energy_capacity','grid_fee','fuel','carbon_behg','carbon_ets2','carbon_internal','feed_in','charging_revenue',
                                              'material','freight','travel','waste_disposal','scrap_revenue')),
  activity_type TEXT,                         -- activity type the price applies to; NULL for carbon prices
  contract_id   INTEGER REFERENCES energy_contract(id),
  valid_from    TEXT NOT NULL,
  valid_to      TEXT,
  value_eur     REAL NOT NULL,
  per_unit_code TEXT NOT NULL REFERENCES unit(code),  -- e.g. 'kWh', 'kW', 't', 'tkm', 'km', 'pkm'
  is_scenario   INTEGER NOT NULL DEFAULT 0 CHECK (is_scenario IN (0,1)),
  source_note   TEXT
) STRICT;

INSERT INTO price_new SELECT * FROM price;
DROP TABLE price;
ALTER TABLE price_new RENAME TO price;

PRAGMA foreign_keys = ON;
