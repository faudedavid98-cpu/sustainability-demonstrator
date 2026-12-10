-- Factor library (AP4): provenance of factor sets, refrigerant blends, year policy.
-- Factor values themselves come from data/factors/sets/*.json via db/tools/import-factors.mjs.

UPDATE schema_meta SET value = '3' WHERE key = 'schema_version';

-- Provenance: which original file a set was built from, and what it is for.
ALTER TABLE factor_set ADD COLUMN source_file    TEXT;     -- original publisher file name
ALTER TABLE factor_set ADD COLUMN source_sha256  TEXT;     -- checksum of that original file
ALTER TABLE factor_set ADD COLUMN reference_year INTEGER;  -- Bezugsjahr of the publication
ALTER TABLE factor_set ADD COLUMN region         TEXT;     -- 'DE', 'GB', ...
ALTER TABLE factor_set ADD COLUMN purpose        TEXT NOT NULL DEFAULT 'inventory'
  CHECK (purpose IN ('inventory','funding'));             -- funding = e.g. BAFA values for the measure calculator only
-- factor_set.checksum (from 0001) = SHA-256 of the curated set file that was imported.

ALTER TABLE emission_factor ADD COLUMN note TEXT;          -- publisher remark or our mapping remark

-- A factor set is frozen as a whole.
CREATE TRIGGER trg_factor_set_no_edit BEFORE UPDATE ON factor_set
BEGIN
  SELECT RAISE(ABORT, 'factor_set is immutable: import a new version');
END;

CREATE TRIGGER trg_factor_set_no_delete BEFORE DELETE ON factor_set
WHEN EXISTS (SELECT 1 FROM emission_factor f WHERE f.factor_set_id = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'factor_set has factors and cannot be deleted');
END;

-- Once a calculation run uses a set, nothing can be added to it.
CREATE TRIGGER trg_factor_no_insert_into_used_set BEFORE INSERT ON emission_factor
WHEN EXISTS (SELECT 1 FROM calculation_run_factor_set u WHERE u.factor_set_id = NEW.factor_set_id)
BEGIN
  SELECT RAISE(ABORT, 'factor_set is used by a calculation run and frozen');
END;

-- Refrigerant blends: mass shares of the components, so the core can derive
-- the blend GWP from gwp_value and the drilldown shows the derivation.
CREATE TABLE refrigerant_component (
  blend       TEXT NOT NULL,                  -- 'R410A', 'R32'
  component   TEXT NOT NULL,                  -- gas key in gwp_value, e.g. 'HFC-32'
  mass_share  REAL NOT NULL CHECK (mass_share > 0 AND mass_share <= 1),
  source_ref  TEXT NOT NULL,
  PRIMARY KEY (blend, component)
) STRICT;

INSERT INTO refrigerant_component (blend, component, mass_share, source_ref) VALUES
  ('R410A', 'HFC-32',  0.5, 'ISO 817 / ANSI/ASHRAE 34'),
  ('R410A', 'HFC-125', 0.5, 'ISO 817 / ANSI/ASHRAE 34'),
  ('R32',   'HFC-32',  1.0, 'ISO 817 / ANSI/ASHRAE 34');

-- Which factor set versions apply to which reporting year (policy 'frozen_per_year').
-- Rule: the newest set available when the year is reported; later years keep using
-- the newest set until a newer publication is imported and a new config version says so.
INSERT INTO config_value (config_set_id, key, value_json) VALUES
  (1, 'factor_sets_by_year', '{
    "2023": [["UBA","1.1"],["DESNZ","2026-v1.2"],["custom","refrigerants-1"]],
    "2024": [["UBA","2.1"],["DESNZ","2026-v1.2"],["custom","refrigerants-1"]],
    "2025": [["UBA","2.1"],["DESNZ","2026-v1.2"],["custom","refrigerants-1"]],
    "2026": [["UBA","2.1"],["DESNZ","2026-v1.2"],["custom","refrigerants-1"]]
  }');
