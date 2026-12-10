-- Sustainability Demonstrator: database schema v1 (AP3)
-- Target: SQLite >= 3.38 (JSON functions, STRICT tables).
-- One database file holds exactly one company (see docs/datenmodell.md).
--
-- Conventions
--   * Identifiers in English, snake_case. Display texts via translation keys (DE/EN).
--   * Time: ISO 8601 UTC text, periods are half-open [period_start, period_end).
--   * Quantities are stored in the unit given next to them; conversion via unit table.
--   * Emission results in kg CO2e (integer-free REAL), costs in EUR.
--   * Nothing that a report was based on is updated in place: activity data is
--     superseded, factor sets are immutable, calculation runs are frozen.

PRAGMA foreign_keys = ON;

------------------------------------------------------------------------------
-- 0. Meta, configuration, translations
------------------------------------------------------------------------------

CREATE TABLE schema_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

INSERT INTO schema_meta (key, value) VALUES ('schema_version', '1');

-- Versioned configuration: a config set is immutable once a calculation run uses it.
CREATE TABLE config_set (
  id           INTEGER PRIMARY KEY,
  version      TEXT NOT NULL UNIQUE,          -- e.g. '2026.1'
  description  TEXT,
  created_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  locked       INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0,1))
) STRICT;

CREATE TABLE config_value (
  config_set_id INTEGER NOT NULL REFERENCES config_set(id),
  key           TEXT NOT NULL,                -- e.g. 'gwp_set', 'base_year', 'internal_carbon_price_eur_per_t'
  value_json    TEXT NOT NULL CHECK (json_valid(value_json)),
  PRIMARY KEY (config_set_id, key)
) STRICT;

CREATE TABLE translation (
  key   TEXT NOT NULL,                        -- e.g. 'source.hardening_furnace'
  lang  TEXT NOT NULL CHECK (lang IN ('de','en')),
  text  TEXT NOT NULL,
  PRIMARY KEY (key, lang)
) STRICT;

------------------------------------------------------------------------------
-- 1. Units
------------------------------------------------------------------------------

CREATE TABLE unit (
  code            TEXT PRIMARY KEY,           -- 'kWh', 'MWh', 'l', 'm3', 'kg', 't', 'km', 'tkm', 'EUR'
  dimension       TEXT NOT NULL,              -- 'energy', 'volume', 'mass', 'distance', 'transport', 'currency', 'count'
  to_base_factor  REAL NOT NULL CHECK (to_base_factor > 0)  -- multiply to get the dimension's base unit
) STRICT;

------------------------------------------------------------------------------
-- 2. Organisation axis (drilldown axis 1)
------------------------------------------------------------------------------

CREATE TABLE org_unit (
  id                    INTEGER PRIMARY KEY,
  parent_id             INTEGER REFERENCES org_unit(id),
  kind                  TEXT NOT NULL CHECK (kind IN ('company','site','building','area')),
  code                  TEXT NOT NULL UNIQUE,
  name_key              TEXT NOT NULL,
  consolidation_method  TEXT NOT NULL DEFAULT 'operational_control'
                        CHECK (consolidation_method IN ('operational_control','financial_control','equity_share')),
  equity_share          REAL NOT NULL DEFAULT 1.0 CHECK (equity_share > 0 AND equity_share <= 1),
  country               TEXT NOT NULL DEFAULT 'DE',
  sort_order            INTEGER NOT NULL DEFAULT 0
) STRICT;

-- exactly one root (the company) per database file
CREATE UNIQUE INDEX ux_org_unit_single_root ON org_unit((parent_id IS NULL)) WHERE parent_id IS NULL;

-- Denominators for intensities and other per-year figures (turnover, production, employees).
CREATE TABLE org_metric (
  org_unit_id  INTEGER NOT NULL REFERENCES org_unit(id),
  year         INTEGER NOT NULL,
  metric       TEXT NOT NULL CHECK (metric IN ('turnover','production_output','employees_fte','floor_area')),
  value        REAL NOT NULL,
  unit_code    TEXT NOT NULL REFERENCES unit(code),
  data_quality TEXT NOT NULL DEFAULT 'measured' CHECK (data_quality IN ('measured','calculated','estimated')),
  PRIMARY KEY (org_unit_id, year, metric)
) STRICT;

------------------------------------------------------------------------------
-- 3. Emission axis (drilldown axis 2)
------------------------------------------------------------------------------

-- Fixed classification following the GHG Protocol.
CREATE TABLE ghg_category (
  code                TEXT PRIMARY KEY,       -- 's1_stationary', 's2_electricity', 's3_c01', ...
  scope               INTEGER NOT NULL CHECK (scope IN (1,2,3)),
  scope3_category_no  INTEGER CHECK (scope3_category_no BETWEEN 1 AND 15),
  name_key            TEXT NOT NULL,
  is_relevant         INTEGER NOT NULL DEFAULT 1 CHECK (is_relevant IN (0,1)),
  not_relevant_reason_key TEXT,               -- shown when is_relevant = 0
  sort_order          INTEGER NOT NULL DEFAULT 0,
  CHECK ((scope = 3) = (scope3_category_no IS NOT NULL))
) STRICT;

-- An emission source or asset (furnace, fleet, PV, charging park, sub-metered machine).
-- Sources can be nested (e.g. electricity supply -> compressed air -> compressor 2).
CREATE TABLE emission_source (
  id                INTEGER PRIMARY KEY,
  parent_id         INTEGER REFERENCES emission_source(id),
  org_unit_id       INTEGER NOT NULL REFERENCES org_unit(id),
  ghg_category_code TEXT REFERENCES ghg_category(code),  -- NULL only for pure generation (PV)
  code              TEXT NOT NULL UNIQUE,
  name_key          TEXT NOT NULL,
  role              TEXT NOT NULL DEFAULT 'consumer'
                    CHECK (role IN ('consumer','generator','storage','grouping')),
  scene_node        TEXT,                     -- name of the glTF node to highlight in 3D
  active_from       TEXT,
  active_to         TEXT,
  sort_order        INTEGER NOT NULL DEFAULT 0
) STRICT;

-- A data channel of a source: meter, invoice series, survey, logbook.
-- Interfaces (meters, OCPP) and imports write into streams.
CREATE TABLE data_stream (
  id             INTEGER PRIMARY KEY,
  source_id      INTEGER NOT NULL REFERENCES emission_source(id),
  code           TEXT NOT NULL UNIQUE,
  activity_type  TEXT NOT NULL,               -- 'natural_gas', 'diesel', 'electricity_grid', 'refrigerant_r410a', 'steel_purchased', 'tkm_road', ...
  unit_code      TEXT NOT NULL REFERENCES unit(code),
  origin_kind    TEXT NOT NULL CHECK (origin_kind IN ('meter','invoice','survey','logbook','spend','supplier','derived')),
  resolution     TEXT NOT NULL CHECK (resolution IN ('15min','hour','day','month','year')),
  external_ref   TEXT,                        -- meter id, OCPP charge point id, file mapping key
  part_of_stream_id INTEGER REFERENCES data_stream(id),
                 -- sub-meter: its quantity is already contained in the parent stream.
                 -- The core allocates the parent to sub-meters plus a remainder, so nothing is counted twice.
  description    TEXT
) STRICT;

------------------------------------------------------------------------------
-- 4. Activity data (append-only, corrections supersede)
------------------------------------------------------------------------------

CREATE TABLE import_batch (
  id            INTEGER PRIMARY KEY,
  kind          TEXT NOT NULL CHECK (kind IN ('demo_seed','manual','file','interface')),
  file_name     TEXT,
  checksum      TEXT,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  created_by    TEXT NOT NULL,
  approved_by   TEXT,                         -- human approval (required for AI-assisted mappings)
  approved_at   TEXT
) STRICT;

CREATE TABLE activity_record (
  id               INTEGER PRIMARY KEY,
  stream_id        INTEGER NOT NULL REFERENCES data_stream(id),
  period_start     TEXT NOT NULL,
  period_end       TEXT NOT NULL,
  quantity         REAL NOT NULL,
  unit_code        TEXT NOT NULL REFERENCES unit(code),
  data_quality     TEXT NOT NULL CHECK (data_quality IN ('measured','calculated','estimated')),
  spend_eur        REAL,                      -- optional: invoice amount or spend for spend-based Scope 3
  supplier_ref     TEXT,                      -- optional: supplier for supplier-specific factors
  import_batch_id  INTEGER REFERENCES import_batch(id),
  superseded_by    INTEGER REFERENCES activity_record(id),
  note             TEXT,
  created_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  CHECK (period_end > period_start)
) STRICT;

CREATE INDEX ix_activity_stream_period ON activity_record(stream_id, period_start)
  WHERE superseded_by IS NULL;

------------------------------------------------------------------------------
-- 5. Emission factors (immutable, versioned per source publication)
------------------------------------------------------------------------------

CREATE TABLE factor_set (
  id            INTEGER PRIMARY KEY,
  publisher     TEXT NOT NULL CHECK (publisher IN ('UBA','BAFA','DESNZ','ProBas','supplier','custom')),
  title         TEXT NOT NULL,
  version       TEXT NOT NULL,
  published_on  TEXT,
  url           TEXT,
  license       TEXT,
  checksum      TEXT NOT NULL,                -- of the imported source file
  imported_at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE (publisher, version)
) STRICT;

CREATE TABLE emission_factor (
  id             INTEGER PRIMARY KEY,
  factor_set_id  INTEGER NOT NULL REFERENCES factor_set(id),
  code           TEXT NOT NULL,               -- stable across versions, e.g. 'natural_gas.combustion'
  activity_type  TEXT NOT NULL,
  region         TEXT NOT NULL DEFAULT 'DE',
  valid_year     INTEGER NOT NULL,
  gas            TEXT NOT NULL CHECK (gas IN ('CO2','CH4','N2O','HFC','PFC','SF6','NF3','CO2e')),
  gas_detail     TEXT,                        -- e.g. 'R410A' for refrigerants
  value          REAL NOT NULL,
  per_unit_code  TEXT NOT NULL REFERENCES unit(code),  -- factor is kg gas per 1 per_unit
  boundary       TEXT NOT NULL CHECK (boundary IN ('combustion','upstream','well_to_wheel','lifecycle','spend')),
  scope2_method  TEXT CHECK (scope2_method IN ('location','market')),
  gwp_basis      TEXT,                        -- when gas = 'CO2e': which GWP set the publisher used
  source_ref     TEXT,                        -- table/row in the publication
  UNIQUE (factor_set_id, code, region, valid_year, gas, gas_detail, boundary, scope2_method)
) STRICT;

CREATE TABLE gwp_value (
  gwp_set  TEXT NOT NULL CHECK (gwp_set IN ('AR5','AR6')),
  gas      TEXT NOT NULL,                     -- 'CO2','CH4_fossil','N2O','R410A','R32', ...
  value    REAL NOT NULL,
  PRIMARY KEY (gwp_set, gas)
) STRICT;

-- Which factor code applies to a stream. Resolution to a concrete factor row
-- happens per calculation run through the pinned factor sets.
CREATE TABLE factor_assignment (
  id           INTEGER PRIMARY KEY,
  stream_id    INTEGER NOT NULL REFERENCES data_stream(id),
  factor_code  TEXT NOT NULL,
  boundary     TEXT NOT NULL CHECK (boundary IN ('combustion','upstream','well_to_wheel','lifecycle','spend')),
  result_category_code TEXT NOT NULL REFERENCES ghg_category(code), -- e.g. upstream of fuels -> 's3_c03'
  scope2_method TEXT CHECK (scope2_method IN ('location','market')),
  valid_from   TEXT NOT NULL,
  valid_to     TEXT
) STRICT;

------------------------------------------------------------------------------
-- 6. Market-based Scope 2: contracts and certificates
------------------------------------------------------------------------------

CREATE TABLE energy_contract (
  id                   INTEGER PRIMARY KEY,
  org_unit_id          INTEGER NOT NULL REFERENCES org_unit(id),
  carrier              TEXT NOT NULL CHECK (carrier IN ('electricity','natural_gas','district_heat')),
  supplier             TEXT NOT NULL,
  product              TEXT,
  valid_from           TEXT NOT NULL,
  valid_to             TEXT,
  renewable_share      REAL CHECK (renewable_share BETWEEN 0 AND 1),
  supplier_factor_kg_per_kwh REAL,            -- from the supplier's disclosure (Stromkennzeichnung)
  certificate_type     TEXT CHECK (certificate_type IN ('GO','PPA','none')),
  certificate_mwh      REAL
) STRICT;

------------------------------------------------------------------------------
-- 7. Costs and prices
------------------------------------------------------------------------------

CREATE TABLE price (
  id            INTEGER PRIMARY KEY,
  kind          TEXT NOT NULL CHECK (kind IN ('energy_work','energy_capacity','grid_fee','fuel','carbon_behg','carbon_ets2','carbon_internal','feed_in','charging_revenue')),
  activity_type TEXT,                         -- for energy prices; NULL for carbon prices
  contract_id   INTEGER REFERENCES energy_contract(id),
  valid_from    TEXT NOT NULL,
  valid_to      TEXT,
  value_eur     REAL NOT NULL,
  per_unit_code TEXT NOT NULL REFERENCES unit(code),  -- e.g. 'kWh', 'kW', 't' (carbon)
  is_scenario   INTEGER NOT NULL DEFAULT 0 CHECK (is_scenario IN (0,1)),
  source_note   TEXT
) STRICT;

------------------------------------------------------------------------------
-- 8. Calculation runs and results (frozen once approved)
------------------------------------------------------------------------------

CREATE TABLE calculation_run (
  id             INTEGER PRIMARY KEY,
  reporting_year INTEGER NOT NULL,
  config_set_id  INTEGER NOT NULL REFERENCES config_set(id),
  engine_version TEXT NOT NULL,               -- version of packages/core
  status         TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','superseded')),
  reason         TEXT,                        -- e.g. 'Neuberechnung Basisjahr wegen UBA 2027'
  created_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  approved_by    TEXT,
  approved_at    TEXT,
  CHECK (status = 'draft' OR approved_by IS NOT NULL)
) STRICT;

-- at most one approved (= current) run per year
CREATE UNIQUE INDEX ux_run_current_per_year ON calculation_run(reporting_year) WHERE status = 'approved';

CREATE TABLE calculation_run_factor_set (
  run_id        INTEGER NOT NULL REFERENCES calculation_run(id),
  factor_set_id INTEGER NOT NULL REFERENCES factor_set(id),
  PRIMARY KEY (run_id, factor_set_id)
) STRICT;

-- One row per activity record x factor x gas: the full derivation for drilldown.
CREATE TABLE calculation_result (
  id                 INTEGER PRIMARY KEY,
  run_id             INTEGER NOT NULL REFERENCES calculation_run(id),
  activity_record_id INTEGER NOT NULL REFERENCES activity_record(id),
  source_id          INTEGER NOT NULL REFERENCES emission_source(id),
  org_unit_id        INTEGER NOT NULL REFERENCES org_unit(id),
  ghg_category_code  TEXT NOT NULL REFERENCES ghg_category(code),
  scope2_method      TEXT CHECK (scope2_method IN ('location','market')),
  period_start       TEXT NOT NULL,
  period_end         TEXT NOT NULL,
  emission_factor_id INTEGER REFERENCES emission_factor(id),
  contract_id        INTEGER REFERENCES energy_contract(id),
  gas                TEXT NOT NULL,
  quantity_in_factor_unit REAL NOT NULL,
  gas_kg             REAL NOT NULL,
  gwp                REAL NOT NULL,
  co2e_kg            REAL NOT NULL,
  energy_kwh         REAL,                    -- for energy KPIs (VS B3)
  energy_carrier     TEXT CHECK (energy_carrier IN ('electricity','fuel','heat')),
  is_renewable       INTEGER CHECK (is_renewable IN (0,1))
) STRICT;

CREATE INDEX ix_result_run_cat ON calculation_result(run_id, ghg_category_code);
CREATE INDEX ix_result_run_source ON calculation_result(run_id, source_id);

CREATE TABLE cost_result (
  id                 INTEGER PRIMARY KEY,
  run_id             INTEGER NOT NULL REFERENCES calculation_run(id),
  activity_record_id INTEGER REFERENCES activity_record(id),
  source_id          INTEGER NOT NULL REFERENCES emission_source(id),
  org_unit_id        INTEGER NOT NULL REFERENCES org_unit(id),
  cost_kind          TEXT NOT NULL,            -- same values as price.kind
  price_id           INTEGER REFERENCES price(id),
  period_start       TEXT NOT NULL,
  period_end         TEXT NOT NULL,
  amount_eur         REAL NOT NULL             -- negative = revenue / saving
) STRICT;

------------------------------------------------------------------------------
-- 9. Targets, measures, scenarios
------------------------------------------------------------------------------

CREATE TABLE target (
  id              INTEGER PRIMARY KEY,
  name_key        TEXT NOT NULL,
  scopes          TEXT NOT NULL,              -- '1,2' or '1,2,3'
  base_year       INTEGER NOT NULL,
  target_year     INTEGER NOT NULL,
  reduction_pct   REAL NOT NULL CHECK (reduction_pct BETWEEN 0 AND 100),
  CHECK (target_year > base_year)
) STRICT;

CREATE TABLE measure (
  id                     INTEGER PRIMARY KEY,
  name_key               TEXT NOT NULL,
  source_id              INTEGER REFERENCES emission_source(id),
  start_year             INTEGER NOT NULL,
  capex_eur              REAL NOT NULL DEFAULT 0,
  opex_delta_eur_per_year REAL NOT NULL DEFAULT 0,      -- negative = saving
  activity_change_json   TEXT NOT NULL CHECK (json_valid(activity_change_json)),
                         -- e.g. {"stream":"gas_heating","factor":0.0} + {"stream":"heat_pump_el","add_kwh":420000}
  lifetime_years         INTEGER NOT NULL DEFAULT 15
) STRICT;

CREATE TABLE scenario (
  id         INTEGER PRIMARY KEY,
  name_key   TEXT NOT NULL,
  config_set_id INTEGER REFERENCES config_set(id)  -- e.g. other internal carbon price
) STRICT;

CREATE TABLE scenario_measure (
  scenario_id INTEGER NOT NULL REFERENCES scenario(id),
  measure_id  INTEGER NOT NULL REFERENCES measure(id),
  PRIMARY KEY (scenario_id, measure_id)
) STRICT;

------------------------------------------------------------------------------
-- 10. Reporting datapoints (generic: standard + version + datapoint id)
------------------------------------------------------------------------------

CREATE TABLE datapoint (
  id               INTEGER PRIMARY KEY,
  standard         TEXT NOT NULL,             -- 'VS' (formerly VSME), 'ESRS', 'internal'
  standard_version TEXT NOT NULL,
  datapoint_ref    TEXT NOT NULL,             -- e.g. 'B3.30a', 'E1-6.44a'
  name_key         TEXT NOT NULL,
  unit_code        TEXT,
  requirement      TEXT NOT NULL CHECK (requirement IN ('required','if_applicable','voluntary','internal')),
  rule_json        TEXT NOT NULL CHECK (json_valid(rule_json)),  -- deterministic aggregation rule for the core
  UNIQUE (standard, standard_version, datapoint_ref)
) STRICT;

CREATE TABLE datapoint_value (
  run_id        INTEGER NOT NULL REFERENCES calculation_run(id),
  datapoint_id  INTEGER NOT NULL REFERENCES datapoint(id),
  org_unit_id   INTEGER NOT NULL REFERENCES org_unit(id),
  value_num     REAL,
  value_text    TEXT,
  PRIMARY KEY (run_id, datapoint_id, org_unit_id)
) STRICT;

------------------------------------------------------------------------------
-- 11. AI suggestions (only proposals, human approval required)
------------------------------------------------------------------------------

CREATE TABLE ai_suggestion (
  id            INTEGER PRIMARY KEY,
  kind          TEXT NOT NULL CHECK (kind IN ('data_mapping','legal_change','factor_update')),
  subject_ref   TEXT,                         -- e.g. import_batch id, file column, datapoint ref
  payload_json  TEXT NOT NULL CHECK (json_valid(payload_json)),
  rationale     TEXT NOT NULL,
  sources_json  TEXT CHECK (sources_json IS NULL OR json_valid(sources_json)),
  model         TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  status        TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','approved','rejected','expired')),
  decided_by    TEXT,
  decided_at    TEXT,
  CHECK (status IN ('proposed','expired') OR decided_by IS NOT NULL)
) STRICT;

------------------------------------------------------------------------------
-- 12. Change log (written by triggers for audit-relevant tables)
------------------------------------------------------------------------------

CREATE TABLE change_log (
  id          INTEGER PRIMARY KEY,
  at          TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  table_name  TEXT NOT NULL,
  row_id      INTEGER NOT NULL,
  action      TEXT NOT NULL CHECK (action IN ('insert','update','delete')),
  old_json    TEXT,
  new_json    TEXT
) STRICT;

-- activity_record: only superseded_by may change; no deletes.
CREATE TRIGGER trg_activity_no_edit BEFORE UPDATE ON activity_record
WHEN NEW.quantity IS NOT OLD.quantity OR NEW.unit_code IS NOT OLD.unit_code
  OR NEW.period_start IS NOT OLD.period_start OR NEW.period_end IS NOT OLD.period_end
  OR NEW.stream_id IS NOT OLD.stream_id
BEGIN
  SELECT RAISE(ABORT, 'activity_record is append-only: insert a correction and set superseded_by');
END;

CREATE TRIGGER trg_activity_no_delete BEFORE DELETE ON activity_record
BEGIN
  SELECT RAISE(ABORT, 'activity_record cannot be deleted');
END;

CREATE TRIGGER trg_activity_log_insert AFTER INSERT ON activity_record
BEGIN
  INSERT INTO change_log (table_name, row_id, action, new_json)
  VALUES ('activity_record', NEW.id, 'insert',
          json_object('stream_id', NEW.stream_id, 'period_start', NEW.period_start,
                      'period_end', NEW.period_end, 'quantity', NEW.quantity,
                      'unit_code', NEW.unit_code, 'data_quality', NEW.data_quality));
END;

CREATE TRIGGER trg_activity_log_supersede AFTER UPDATE OF superseded_by ON activity_record
BEGIN
  INSERT INTO change_log (table_name, row_id, action, old_json, new_json)
  VALUES ('activity_record', NEW.id, 'update',
          json_object('superseded_by', OLD.superseded_by),
          json_object('superseded_by', NEW.superseded_by));
END;

-- factor data is immutable after import
CREATE TRIGGER trg_factor_no_edit BEFORE UPDATE ON emission_factor
BEGIN
  SELECT RAISE(ABORT, 'emission_factor is immutable: import a new factor_set version');
END;

CREATE TRIGGER trg_factor_no_delete BEFORE DELETE ON emission_factor
WHEN EXISTS (SELECT 1 FROM calculation_result r WHERE r.emission_factor_id = OLD.id)
BEGIN
  SELECT RAISE(ABORT, 'emission_factor is used by a calculation run');
END;

-- results of approved or superseded runs are frozen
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

CREATE TRIGGER trg_run_log_status AFTER UPDATE OF status ON calculation_run
BEGIN
  INSERT INTO change_log (table_name, row_id, action, old_json, new_json)
  VALUES ('calculation_run', NEW.id, 'update',
          json_object('status', OLD.status),
          json_object('status', NEW.status, 'approved_by', NEW.approved_by, 'reason', NEW.reason));
END;

CREATE TRIGGER trg_factor_assignment_log AFTER INSERT ON factor_assignment
BEGIN
  INSERT INTO change_log (table_name, row_id, action, new_json)
  VALUES ('factor_assignment', NEW.id, 'insert',
          json_object('stream_id', NEW.stream_id, 'factor_code', NEW.factor_code,
                      'boundary', NEW.boundary, 'valid_from', NEW.valid_from));
END;

CREATE TRIGGER trg_ai_suggestion_log AFTER UPDATE OF status ON ai_suggestion
BEGIN
  INSERT INTO change_log (table_name, row_id, action, old_json, new_json)
  VALUES ('ai_suggestion', NEW.id, 'update',
          json_object('status', OLD.status),
          json_object('status', NEW.status, 'decided_by', NEW.decided_by));
END;

------------------------------------------------------------------------------
-- 13. Views for the generic drilldown (current approved run per year)
------------------------------------------------------------------------------

CREATE VIEW v_result_current AS
SELECT r.*, c.scope, c.scope3_category_no, run.reporting_year
FROM calculation_result r
JOIN calculation_run run ON run.id = r.run_id AND run.status = 'approved'
JOIN ghg_category c ON c.code = r.ghg_category_code;

-- Scope 2 is reported twice (location/market). For totals, location-based is the default.
CREATE VIEW v_co2e_by_scope AS
SELECT reporting_year, scope, scope2_method, SUM(co2e_kg) / 1000.0 AS co2e_t
FROM v_result_current
GROUP BY reporting_year, scope, scope2_method;

-- Recursive org path so any level of the tree can be aggregated.
CREATE VIEW v_org_ancestor AS
WITH RECURSIVE a(org_unit_id, ancestor_id, depth) AS (
  SELECT id, id, 0 FROM org_unit
  UNION ALL
  SELECT a.org_unit_id, o.parent_id, a.depth + 1
  FROM a JOIN org_unit o ON o.id = a.ancestor_id
  WHERE o.parent_id IS NOT NULL
)
SELECT * FROM a;

CREATE VIEW v_source_ancestor AS
WITH RECURSIVE a(source_id, ancestor_id, depth) AS (
  SELECT id, id, 0 FROM emission_source
  UNION ALL
  SELECT a.source_id, s.parent_id, a.depth + 1
  FROM a JOIN emission_source s ON s.id = a.ancestor_id
  WHERE s.parent_id IS NOT NULL
)
SELECT * FROM a;
