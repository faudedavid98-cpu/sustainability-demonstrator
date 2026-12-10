// Checks for the scenario adapter and CLI logic (AP18) on a small database.
// Runs with `node --test db/tests/` (Node >= 22.18 for TypeScript type stripping).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { applySchema, importSet, listSetFiles } from '../tools/import-factors.mjs';
import { ensureAssignments, runCalculation } from '../tools/calculate.mjs';
import { runScenario } from '../tools/scenario.mjs';
import { FUNDING_CONVERSIONS, readMeasures } from '../tools/lib/scenario-input.mjs';
import { explainScenarioYear } from '../../packages/core/src/index.ts';

const month = (m) => new Date(Date.UTC(2025, m - 1, 1) - 3_600_000).toISOString().replace('.000Z', 'Z'); // winter months only

function seededDb() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applySchema(db);
  for (const f of listSetFiles()) importSet(db, readFileSync(f, 'utf8'));
  db.exec(`
    INSERT INTO org_unit (id, parent_id, kind, code, name_key) VALUES (1, NULL, 'company', 'co', 'org.co'), (2, 1, 'site', 'plant', 'org.plant');
    INSERT INTO emission_source (id, parent_id, org_unit_id, ghg_category_code, code, name_key, role) VALUES
      (10, NULL, 2, 's1_stationary', 'gas_supply', 'source.gas_supply', 'grouping'),
      (11, 10, 2, 's1_stationary', 'furnace', 'source.furnace', 'consumer'),
      (40, NULL, 2, 's2_electricity', 'electricity', 'source.electricity', 'consumer');
    INSERT INTO data_stream (id, source_id, code, activity_type, unit_code, origin_kind, resolution, part_of_stream_id) VALUES
      (1, 10, 'gas_main', 'natural_gas', 'kWh', 'invoice', 'month', NULL),
      (2, 11, 'gas_furnace', 'natural_gas', 'kWh', 'meter', 'month', 1),
      (3, 40, 'el_grid', 'electricity_grid', 'kWh', 'invoice', 'month', NULL);
    INSERT INTO import_batch (id, kind, created_by) VALUES (1, 'manual', 'test');
    INSERT INTO measure (id, name_key, source_id, start_year, capex_eur, opex_delta_eur_per_year, activity_change_json, lifetime_years) VALUES
      (1, 'measure.hybrid', 11, 2026, 1000, 0,
       '{"implemented":false,"effects":[{"streamCode":"gas_furnace","change":{"kind":"relative","pct":-50}},{"streamCode":"el_grid","change":{"kind":"absolute","quantity":2000,"unitCode":"kWh"},"sourceCode":"furnace"}]}', 10),
      (2, 'measure.old', 11, 2024, 1, 0, '{"implemented":true,"effects":[]}', 10);
    INSERT INTO scenario (id, name_key, config_set_id) VALUES (1, 'scenario.actual', 1), (2, 'scenario.plan', 1);
    INSERT INTO scenario_measure (scenario_id, measure_id) VALUES (1, 2), (2, 1), (2, 2);
    INSERT INTO target (id, name_key, scopes, base_year, target_year, reduction_pct) VALUES (1, 'target.s12', '1,2', 2025, 2030, 42);
  `);
  const ins = db.prepare(`INSERT INTO activity_record (stream_id, period_start, period_end, quantity, unit_code, data_quality, supplier_ref, import_batch_id)
    VALUES (?, ?, ?, ?, ?, 'measured', NULL, 1)`);
  ins.run(1, month(1), month(2), 10000, 'kWh');
  ins.run(2, month(1), month(2), 8000, 'kWh');
  ins.run(3, month(1), month(2), 5000, 'kWh');
  ensureAssignments(db, '2000-01-01T00:00:00Z');
  runCalculation(db, 2025, { approveBy: 'Test' });
  return db;
}

test('reads measures with the uniform effect format', () => {
  const m = readMeasures(seededDb());
  assert.equal(m.length, 2);
  assert.equal(m[0].implemented, false);
  assert.deepEqual(m[0].effects[0], { streamCode: 'gas_furnace', change: { kind: 'relative', pct: -50 } });
  assert.equal(m[0].sourceCode, 'furnace');
  assert.equal(m[1].implemented, true);
});

test('projects from the approved run: actuals unchanged, measure from its start year', () => {
  const db = seededDb();
  const { si, out } = runScenario(db);
  assert.deepEqual(si.settings.enabledMeasureIds, [1, 2]);
  const ref = out.years.find((y) => y.year === 2025);
  const y26 = out.years.find((y) => y.year === 2026);
  assert.equal(ref.kind, 'actual');
  assert.equal(out.endYear, 2030);
  const m = out.measures.find((x) => x.measureId === 1);
  // furnace 8000 kWh -50 % = -4000 kWh gas; +2000 kWh grid
  assert.equal(m.lines.find((l) => l.categoryCode === 's1_stationary').quantity, -4000);
  assert.ok(Math.abs(y26.totals.scope1 - (ref.totals.scope1 + m.co2eKg.scope1)) < 1e-6);
  assert.ok(m.co2eKg.scope2Location > 0);
  const e = explainScenarioYear(out, 2030, [1, 2]);
  assert.ok(Math.abs(e.children.reduce((s, c) => s + c.value, 0) - e.value) < 1e-6);
  assert.equal(out.targets[0].baseYear, 2025);
});

test('switching a measure off and setting the carbon price changes the result', () => {
  const db = seededDb();
  const off = runScenario(db, { enabledMeasureIds: [] }).out;
  const on = runScenario(db, { carbonPriceEurPerT: 200 }).out;
  assert.deepEqual(off.years.find((y) => y.year === 2030).activeMeasureIds, []);
  assert.equal(on.years.find((y) => y.year === 2030).costs.carbonPriceEurPerT, 200);
});

test('BAFA conversions come from EBeV 2030 (heating values)', () => {
  const byType = Object.fromEntries(FUNDING_CONVERSIONS.map((c) => [c.activityType, c.kwhHiPerUnit]));
  assert.equal(byType.natural_gas, 0.903);
  assert.ok(Math.abs(byType.diesel - 10.046) < 0.001);
  assert.ok(Math.abs(byType.petrol - 9.123) < 0.001);
  assert.ok(Math.abs(byType.lpg - 12.778) < 0.001);
});
