// Schema checks for AP3. Runs without dependencies: `node --test db/tests/`
// Uses node:sqlite (Node >= 22.5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

function freshDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(read('schema/0001_init.sql'));
  db.exec(read('schema/0002_reference_data.sql'));
  db.exec(read('schema/0003_factor_library.sql'));
  return db;
}

function seedMinimal(db) {
  db.exec(`
    INSERT INTO org_unit (id, parent_id, kind, code, name_key) VALUES
      (1, NULL, 'company', 'mwm', 'org.mwm'),
      (2, 1, 'site', 'plant', 'org.plant'),
      (3, 1, 'site', 'warehouse', 'org.warehouse');
    INSERT INTO org_metric VALUES (1, 2023, 'turnover', 90, 'MEUR', 'measured');
    INSERT INTO emission_source (id, org_unit_id, ghg_category_code, code, name_key) VALUES
      (10, 2, 's1_stationary', 'furnace', 'source.furnace'),
      (11, 2, 's2_electricity', 'grid_plant', 'source.grid_plant');
    INSERT INTO emission_source (id, parent_id, org_unit_id, ghg_category_code, code, name_key) VALUES
      (12, 11, 2, 's2_electricity', 'compressed_air', 'source.compressed_air');
    INSERT INTO data_stream (id, source_id, code, activity_type, unit_code, origin_kind, resolution) VALUES
      (100, 10, 'gas_furnace', 'natural_gas', 'kWh', 'invoice', 'month'),
      (101, 11, 'el_plant', 'electricity_grid', 'kWh', 'meter', 'hour');
    INSERT INTO data_stream (id, source_id, code, activity_type, unit_code, origin_kind, resolution, part_of_stream_id) VALUES
      (102, 12, 'el_compressed_air', 'electricity_grid', 'kWh', 'meter', 'hour', 101);
    INSERT INTO import_batch (id, kind, created_by) VALUES (1, 'demo_seed', 'ap6');
    INSERT INTO activity_record (id, stream_id, period_start, period_end, quantity, unit_code, data_quality, import_batch_id) VALUES
      (1000, 100, '2023-01-01T00:00:00Z', '2023-02-01T00:00:00Z', 500000, 'kWh', 'measured', 1),
      (1001, 101, '2023-01-01T00:00:00Z', '2023-01-01T01:00:00Z', 800, 'kWh', 'measured', 1);
    INSERT INTO factor_set (id, publisher, title, version, checksum) VALUES (1, 'UBA', 'test', 'test-1', 'x');
    INSERT INTO emission_factor (id, factor_set_id, code, activity_type, valid_year, gas, value, per_unit_code, boundary, scope2_method) VALUES
      (1, 1, 'natural_gas.combustion', 'natural_gas', 2023, 'CO2', 0.2, 'kWh', 'combustion', NULL),
      (2, 1, 'electricity.grid_de', 'electricity_grid', 2023, 'CO2e', 0.4, 'kWh', 'combustion', 'location');
    INSERT INTO calculation_run (id, reporting_year, config_set_id, engine_version) VALUES (1, 2023, 1, '0.0.0-test');
    INSERT INTO calculation_run_factor_set VALUES (1, 1);
    INSERT INTO calculation_result (run_id, activity_record_id, source_id, org_unit_id, ghg_category_code, scope2_method,
        period_start, period_end, emission_factor_id, gas, quantity_in_factor_unit, gas_kg, gwp, co2e_kg, energy_kwh, energy_carrier, is_renewable) VALUES
      (1, 1000, 10, 2, 's1_stationary', NULL, '2023-01-01T00:00:00Z', '2023-02-01T00:00:00Z', 1, 'CO2', 500000, 100000, 1, 100000, 500000, 'fuel', 0),
      (1, 1001, 11, 2, 's2_electricity', 'location', '2023-01-01T00:00:00Z', '2023-01-01T01:00:00Z', 2, 'CO2e', 800, 320, 1, 320, 800, 'electricity', 0);
  `);
}

test('schema and reference data load', () => {
  const db = freshDb();
  const n = db.prepare('SELECT COUNT(*) n FROM ghg_category WHERE scope = 3 AND is_relevant = 1').get().n;
  assert.equal(n, 8, 'AP1 decided 8 relevant Scope 3 categories');
});

test('only one company root per database file', () => {
  const db = freshDb();
  seedMinimal(db);
  assert.throws(() =>
    db.exec(`INSERT INTO org_unit (parent_id, kind, code, name_key) VALUES (NULL, 'company', 'other', 'org.other')`),
  );
});

test('activity data is append-only, corrections supersede', () => {
  const db = freshDb();
  seedMinimal(db);
  assert.throws(() => db.exec('UPDATE activity_record SET quantity = 1 WHERE id = 1000'), /append-only/);
  assert.throws(() => db.exec('DELETE FROM activity_record WHERE id = 1000'), /cannot be deleted/);
  db.exec(`INSERT INTO activity_record (id, stream_id, period_start, period_end, quantity, unit_code, data_quality)
           VALUES (1002, 100, '2023-01-01T00:00:00Z', '2023-02-01T00:00:00Z', 510000, 'kWh', 'measured');
           UPDATE activity_record SET superseded_by = 1002 WHERE id = 1000;`);
  const log = db.prepare(`SELECT COUNT(*) n FROM change_log WHERE table_name = 'activity_record'`).get().n;
  assert.equal(log, 4, '3 inserts + 1 supersede are logged');
});

test('factors are immutable', () => {
  const db = freshDb();
  seedMinimal(db);
  assert.throws(() => db.exec('UPDATE emission_factor SET value = 0.1 WHERE id = 1'), /immutable/);
});

test('approved runs are frozen and only one per year is current', () => {
  const db = freshDb();
  seedMinimal(db);
  db.exec(`UPDATE calculation_run SET status = 'approved', approved_by = 'David', approved_at = '2026-12-10T00:00:00Z' WHERE id = 1`);
  assert.throws(() => db.exec('UPDATE calculation_result SET co2e_kg = 0 WHERE run_id = 1'), /frozen/);
  db.exec(`INSERT INTO calculation_run (id, reporting_year, config_set_id, engine_version) VALUES (2, 2023, 1, '0.0.1')`);
  assert.throws(() =>
    db.exec(`UPDATE calculation_run SET status = 'approved', approved_by = 'David' WHERE id = 2`),
  );
  assert.throws(() => db.exec(`UPDATE calculation_run SET status = 'approved' WHERE id = 2`));
});

test('drilldown views aggregate by scope and along both trees', () => {
  const db = freshDb();
  seedMinimal(db);
  db.exec(`UPDATE calculation_run SET status = 'approved', approved_by = 'David' WHERE id = 1`);
  const rows = db.prepare('SELECT scope, co2e_t FROM v_co2e_by_scope ORDER BY scope').all();
  assert.deepEqual(rows.map((r) => [r.scope, r.co2e_t]), [[1, 100], [2, 0.32]]);
  const plant = db.prepare(`
    SELECT SUM(r.co2e_kg) kg FROM v_result_current r
    JOIN v_org_ancestor a ON a.org_unit_id = r.org_unit_id
    WHERE a.ancestor_id = 1`).get().kg;
  assert.equal(plant, 100320);
  const depth = db.prepare('SELECT MAX(depth) d FROM v_source_ancestor WHERE source_id = 12').get().d;
  assert.equal(depth, 1);
});

test('datapoint catalog loads into the datapoint table', () => {
  const db = freshDb();
  const catalog = JSON.parse(read('catalog/datapoints.json'));
  const insert = db.prepare(`INSERT INTO datapoint (standard, standard_version, datapoint_ref, name_key, unit_code, requirement, rule_json)
                             VALUES (?, ?, ?, ?, ?, ?, ?)`);
  for (const d of catalog.datapoints) {
    insert.run(d.standard, d.standard_version, d.ref, d.name_key, d.unit, d.requirement, JSON.stringify(d.rule));
  }
  const n = db.prepare(`SELECT COUNT(*) n FROM datapoint WHERE standard = 'VS'`).get().n;
  assert.ok(n >= 8);
});

test('AI suggestions need a human decision', () => {
  const db = freshDb();
  db.exec(`INSERT INTO ai_suggestion (id, kind, payload_json, rationale, model) VALUES (1, 'data_mapping', '{}', 'r', 'm')`);
  assert.throws(() => db.exec(`UPDATE ai_suggestion SET status = 'approved' WHERE id = 1`));
  db.exec(`UPDATE ai_suggestion SET status = 'approved', decided_by = 'David' WHERE id = 1`);
});
