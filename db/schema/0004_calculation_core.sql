-- Calculation core (AP5): manual factor adjustments, monthly results with
-- derivation, frozen factor snapshots per run.

UPDATE schema_meta SET value = '4' WHERE key = 'schema_version';

------------------------------------------------------------------------------
-- 1. Manual factor adjustments (decision 2026-12-10)
--    The published factor stays untouched. An adjustment is its own record
--    with value, reason, author and approval. It only affects new runs.
------------------------------------------------------------------------------

CREATE TABLE factor_adjustment (
  id               INTEGER PRIMARY KEY,
  factor_code      TEXT NOT NULL,              -- stable code from data/factors/codes.json
  boundary         TEXT NOT NULL CHECK (boundary IN ('combustion','upstream','well_to_wheel','lifecycle','spend')),
  scope2_method    TEXT CHECK (scope2_method IN ('location','market')),
  supplier_ref     TEXT,                       -- NULL = all records; else only records of this supplier
  valid_from_year  INTEGER NOT NULL,
  valid_to_year    INTEGER,
  gas              TEXT NOT NULL DEFAULT 'CO2e',
  gas_detail       TEXT,
  value            REAL NOT NULL CHECK (value >= 0),
  per_unit_code    TEXT NOT NULL REFERENCES unit(code),
  gwp_basis        TEXT,                       -- for CO2e values: which GWP set the source used
  replaces_factor_id INTEGER REFERENCES emission_factor(id),  -- published factor it replaces (for display)
  reason           TEXT NOT NULL CHECK (length(trim(reason)) > 0),
  evidence         TEXT,                       -- e.g. supplier EPD, document reference
  status           TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','withdrawn')),
  created_by       TEXT NOT NULL CHECK (length(trim(created_by)) > 0),
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  approved_by      TEXT,
  approved_at      TEXT,
  withdrawn_reason TEXT,
  CHECK (valid_to_year IS NULL OR valid_to_year >= valid_from_year),
  CHECK (status = 'draft' OR approved_by IS NOT NULL),
  CHECK (status <> 'withdrawn' OR withdrawn_reason IS NOT NULL)
) STRICT;

-- Values never change; only the status moves draft -> approved -> withdrawn.
CREATE TRIGGER trg_factor_adjustment_no_edit BEFORE UPDATE ON factor_adjustment
WHEN NEW.factor_code IS NOT OLD.factor_code OR NEW.boundary IS NOT OLD.boundary
  OR NEW.scope2_method IS NOT OLD.scope2_method OR NEW.supplier_ref IS NOT OLD.supplier_ref
  OR NEW.valid_from_year IS NOT OLD.valid_from_year OR NEW.valid_to_year IS NOT OLD.valid_to_year
  OR NEW.gas IS NOT OLD.gas OR NEW.gas_detail IS NOT OLD.gas_detail OR NEW.value IS NOT OLD.value
  OR NEW.per_unit_code IS NOT OLD.per_unit_code OR NEW.reason IS NOT OLD.reason
  OR NEW.created_by IS NOT OLD.created_by OR NEW.created_at IS NOT OLD.created_at
BEGIN
  SELECT RAISE(ABORT, 'factor_adjustment is immutable: create a new adjustment');
END;

CREATE TRIGGER trg_factor_adjustment_status BEFORE UPDATE OF status ON factor_adjustment
WHEN NOT ((OLD.status = 'draft' AND NEW.status IN ('approved','withdrawn'))
       OR (OLD.status = 'approved' AND NEW.status = 'withdrawn')
       OR OLD.status = NEW.status)
BEGIN
  SELECT RAISE(ABORT, 'factor_adjustment status can only move draft -> approved -> withdrawn');
END;

CREATE TRIGGER trg_factor_adjustment_no_delete BEFORE DELETE ON factor_adjustment
BEGIN
  SELECT RAISE(ABORT, 'factor_adjustment cannot be deleted: withdraw it with a reason');
END;

CREATE TRIGGER trg_factor_adjustment_log_insert AFTER INSERT ON factor_adjustment
BEGIN
  INSERT INTO change_log (table_name, row_id, action, new_json)
  VALUES ('factor_adjustment', NEW.id, 'insert',
          json_object('factor_code', NEW.factor_code, 'supplier_ref', NEW.supplier_ref, 'value', NEW.value,
                      'per_unit_code', NEW.per_unit_code, 'reason', NEW.reason, 'created_by', NEW.created_by));
END;

CREATE TRIGGER trg_factor_adjustment_log_status AFTER UPDATE OF status ON factor_adjustment
WHEN NEW.status IS NOT OLD.status
BEGIN
  INSERT INTO change_log (table_name, row_id, action, old_json, new_json)
  VALUES ('factor_adjustment', NEW.id, 'update',
          json_object('status', OLD.status),
          json_object('status', NEW.status, 'approved_by', NEW.approved_by, 'withdrawn_reason', NEW.withdrawn_reason));
END;

------------------------------------------------------------------------------
-- 2. What a run used: adjustments and the resolved factors as a snapshot
--    (so the info button of a frozen year still shows the exact derivation).
------------------------------------------------------------------------------

CREATE TABLE calculation_run_adjustment (
  run_id        INTEGER NOT NULL REFERENCES calculation_run(id),
  adjustment_id INTEGER NOT NULL REFERENCES factor_adjustment(id),
  PRIMARY KEY (run_id, adjustment_id)
) STRICT;

CREATE TABLE calculation_run_factor (
  run_id       INTEGER NOT NULL REFERENCES calculation_run(id),
  factor_key   TEXT NOT NULL,                  -- ResolvedFactor.key of the core
  factor_json  TEXT NOT NULL CHECK (json_valid(factor_json)),  -- gases, GWP, provenance
  PRIMARY KEY (run_id, factor_key)
) STRICT;

ALTER TABLE calculation_run ADD COLUMN issues_json TEXT CHECK (issues_json IS NULL OR json_valid(issues_json));
ALTER TABLE calculation_run ADD COLUMN config_json TEXT CHECK (config_json IS NULL OR json_valid(config_json));

------------------------------------------------------------------------------
-- 3. Results per month (decision 2026-12-10): one row per local month ×
--    stream × target source × factor × gas. Hourly detail is recomputed on
--    demand by the deterministic core from raw data and the run snapshot.
--    Rebuilt with the SQLite 12-step procedure; existing rows are kept.
------------------------------------------------------------------------------

DROP VIEW v_co2e_by_scope;
DROP VIEW v_result_current;
DROP TRIGGER trg_factor_no_delete;  -- references calculation_result, recreated below

CREATE TABLE calculation_result_new (
  id                 INTEGER PRIMARY KEY,
  run_id             INTEGER NOT NULL REFERENCES calculation_run(id),
  month              TEXT NOT NULL,            -- 'YYYY-MM', local time
  activity_record_id INTEGER REFERENCES activity_record(id),  -- only set for single-record rows (legacy)
  stream_id          INTEGER REFERENCES data_stream(id),
  allocation_stream_id INTEGER REFERENCES data_stream(id),     -- sub-meter whose share this is
  is_allocated       INTEGER NOT NULL DEFAULT 0 CHECK (is_allocated IN (0,1)),
  source_id          INTEGER NOT NULL REFERENCES emission_source(id),
  org_unit_id        INTEGER NOT NULL REFERENCES org_unit(id),
  ghg_category_code  TEXT NOT NULL REFERENCES ghg_category(code),
  scope2_method      TEXT CHECK (scope2_method IN ('location','market')),
  period_start       TEXT NOT NULL,
  period_end         TEXT NOT NULL,
  factor_key         TEXT,                     -- -> calculation_run_factor
  emission_factor_id INTEGER REFERENCES emission_factor(id),
  adjustment_id      INTEGER REFERENCES factor_adjustment(id),
  contract_id        INTEGER REFERENCES energy_contract(id),
  gas                TEXT NOT NULL,
  quantity           REAL,                     -- in the stream's unit
  quantity_unit      TEXT REFERENCES unit(code),
  quantity_in_factor_unit REAL NOT NULL,
  gas_kg             REAL NOT NULL,
  gwp                REAL NOT NULL,
  co2e_kg            REAL NOT NULL,
  record_count       INTEGER NOT NULL DEFAULT 1,
  qty_measured       REAL NOT NULL DEFAULT 0,
  qty_calculated     REAL NOT NULL DEFAULT 0,
  qty_estimated      REAL NOT NULL DEFAULT 0,
  energy_kwh         REAL,
  energy_carrier     TEXT CHECK (energy_carrier IN ('electricity','fuel','heat')),
  is_renewable       INTEGER CHECK (is_renewable IN (0,1))
) STRICT;

INSERT INTO calculation_result_new (id, run_id, month, activity_record_id, source_id, org_unit_id, ghg_category_code,
  scope2_method, period_start, period_end, emission_factor_id, contract_id, gas, quantity_in_factor_unit, gas_kg, gwp,
  co2e_kg, record_count, energy_kwh, energy_carrier, is_renewable)
SELECT id, run_id, substr(period_start, 1, 7), activity_record_id, source_id, org_unit_id, ghg_category_code,
  scope2_method, period_start, period_end, emission_factor_id, contract_id, gas, quantity_in_factor_unit, gas_kg, gwp,
  co2e_kg, 1, energy_kwh, energy_carrier, is_renewable
FROM calculation_result;

DROP TABLE calculation_result;
ALTER TABLE calculation_result_new RENAME TO calculation_result;

CREATE TRIGGER trg_factor_no_delete BEFORE DELETE ON emission_factor
WHEN EXISTS (SELECT 1 FROM calculation_result r WHERE r.emission_factor_id = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'emission_factor is used by a calculation run');
END;

CREATE INDEX ix_result_run_cat ON calculation_result(run_id, ghg_category_code);
CREATE INDEX ix_result_run_source ON calculation_result(run_id, source_id);
CREATE INDEX ix_result_run_month ON calculation_result(run_id, month);

CREATE TRIGGER trg_result_frozen_insert BEFORE INSERT ON calculation_result
WHEN (SELECT status FROM calculation_run WHERE id = NEW.run_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'calculation run is frozen');
END;

CREATE TRIGGER trg_result_frozen_update BEFORE UPDATE ON calculation_result
WHEN (SELECT status FROM calculation_run WHERE id = OLD.run_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'calculation run is frozen');
END;

CREATE TRIGGER trg_result_frozen_delete BEFORE DELETE ON calculation_result
WHEN (SELECT status FROM calculation_run WHERE id = OLD.run_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'calculation run is frozen');
END;

-- snapshots and links of frozen runs are frozen too
CREATE TRIGGER trg_run_factor_frozen BEFORE INSERT ON calculation_run_factor
WHEN (SELECT status FROM calculation_run WHERE id = NEW.run_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'calculation run is frozen');
END;

CREATE TRIGGER trg_run_factor_no_change BEFORE UPDATE ON calculation_run_factor
BEGIN
  SELECT RAISE(ABORT, 'calculation_run_factor is a snapshot');
END;

CREATE VIEW v_result_current AS
SELECT r.*, c.scope, c.scope3_category_no, run.reporting_year
FROM calculation_result r
JOIN calculation_run run ON run.id = r.run_id AND run.status = 'approved'
JOIN ghg_category c ON c.code = r.ghg_category_code;

CREATE VIEW v_co2e_by_scope AS
SELECT reporting_year, scope, scope2_method, SUM(co2e_kg) / 1000.0 AS co2e_t
FROM v_result_current
GROUP BY reporting_year, scope, scope2_method;

------------------------------------------------------------------------------
-- 4. Cost results: monthly, with price × quantity for the info button
------------------------------------------------------------------------------

ALTER TABLE cost_result ADD COLUMN month TEXT;
ALTER TABLE cost_result ADD COLUMN stream_id INTEGER REFERENCES data_stream(id);
ALTER TABLE cost_result ADD COLUMN basis_quantity REAL;
ALTER TABLE cost_result ADD COLUMN basis_unit TEXT;
ALTER TABLE cost_result ADD COLUMN unit_price_eur REAL;
ALTER TABLE cost_result ADD COLUMN is_shadow INTEGER NOT NULL DEFAULT 0 CHECK (is_shadow IN (0,1));

CREATE TRIGGER trg_cost_frozen_insert BEFORE INSERT ON cost_result
WHEN (SELECT status FROM calculation_run WHERE id = NEW.run_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'calculation run is frozen');
END;

CREATE TRIGGER trg_cost_frozen_change BEFORE UPDATE ON cost_result
WHEN (SELECT status FROM calculation_run WHERE id = OLD.run_id) <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'calculation run is frozen');
END;

------------------------------------------------------------------------------
-- 5. New configuration keys (start configuration)
------------------------------------------------------------------------------

INSERT OR IGNORE INTO config_value (config_set_id, key, value_json) VALUES
  (1, 'time_zone',                '"Europe/Berlin"'),
  (1, 'aviation_rfi_multiplier',  '1.7'),             -- decision 2026-12-10: flights with RFI (DESNZ factor)
  (1, 'aviation_activity_types',  '["business_travel_air"]');
