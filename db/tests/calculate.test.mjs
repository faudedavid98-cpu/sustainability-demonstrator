// Checks for the calculation run storage (AP5, migration 0004).
// Runs with `node --test db/tests/` (Node >= 22.18 for TypeScript type stripping).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { applySchema, importSet, listSetFiles } from '../tools/import-factors.mjs';
import { ensureAssignments, runCalculation } from '../tools/calculate.mjs';
import { explainEmissions, renderExplanation } from '../../packages/core/src/index.ts';

const Y2025 = '2024-12-31T23:00:00Z';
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
      (40, NULL, 2, 's2_electricity', 'electricity', 'source.electricity', 'consumer'),
      (61, NULL, 1, 's3_c01', 'steel', 'source.steel', 'consumer');
    INSERT INTO data_stream (id, source_id, code, activity_type, unit_code, origin_kind, resolution, part_of_stream_id) VALUES
      (1, 10, 'gas_main', 'natural_gas', 'kWh', 'invoice', 'month', NULL),
      (2, 11, 'gas_furnace', 'natural_gas', 'kWh', 'meter', 'month', 1),
      (3, 40, 'el_grid', 'electricity_grid', 'kWh', 'invoice', 'month', NULL),
      (4, 61, 'purchase_steel', 'steel_purchased', 't', 'invoice', 'month', NULL);
    INSERT INTO import_batch (id, kind, created_by) VALUES (1, 'manual', 'test');
    INSERT INTO energy_contract (id, org_unit_id, carrier, supplier, valid_from, supplier_factor_kg_per_kwh, certificate_type)
      VALUES (1, 1, 'electricity', 'Stadtwerke', '${Y2025}', 0.3, 'none');
  `);
  const ins = db.prepare(`INSERT INTO activity_record (stream_id, period_start, period_end, quantity, unit_code, data_quality, supplier_ref, import_batch_id)
    VALUES (?, ?, ?, ?, ?, 'measured', ?, 1)`);
  ins.run(1, month(1), month(2), 10000, 'kWh', null);
  ins.run(2, month(1), month(2), 8000, 'kWh', null);
  ins.run(3, month(1), month(2), 5000, 'kWh', null);
  ins.run(4, month(2), month(3), 10, 't', 'supplier.green');
  // a wrong invoice, corrected: must not count
  const wrong = ins.run(1, month(2), month(3), 99999, 'kWh', null).lastInsertRowid;
  const right = ins.run(1, month(2), month(3), 2000, 'kWh', null).lastInsertRowid;
  db.prepare('UPDATE activity_record SET superseded_by = ? WHERE id = ?').run(right, wrong);
  ensureAssignments(db, '2000-01-01T00:00:00Z');
  return db;
}

const total = (db, runId, where) =>
  db.prepare(`SELECT COALESCE(SUM(co2e_kg), 0) AS kg FROM calculation_result WHERE run_id = ? AND ${where}`).get(runId).kg;

test('default assignments follow the factor codes (incl. upstream, no sub-meter)', () => {
  const db = seededDb();
  const rows = db.prepare('SELECT stream_id, factor_code FROM factor_assignment ORDER BY stream_id, factor_code').all();
  assert.deepEqual(
    rows.map((r) => `${r.stream_id}:${r.factor_code}`),
    ['1:natural_gas.combustion', '1:natural_gas.upstream', '3:electricity_grid.location', '3:electricity_grid.upstream', '4:steel_purchased.cradle_to_gate'],
  );
});

test('a run stores monthly results equal to the core output, superseded records excluded', () => {
  const db = seededDb();
  const { runId, output } = runCalculation(db, 2025);
  const coreKg = output.emissions.reduce((s, b) => s + b.co2eKg, 0);
  assert.ok(Math.abs(total(db, runId, '1 = 1') - coreKg) < 1e-6);
  const gasQty = db.prepare(`SELECT SUM(quantity) q FROM calculation_result WHERE run_id = ? AND ghg_category_code = 's1_stationary' AND gas = 'CO2'`).get(runId).q;
  assert.equal(gasQty, 12000);
  // furnace gets 8000 of the January 10000 kWh
  const furnace = db.prepare(`SELECT SUM(quantity) q FROM calculation_result WHERE run_id = ? AND source_id = 11 AND gas = 'CO2' AND ghg_category_code = 's1_stationary'`).get(runId).q;
  assert.equal(furnace, 8000);
  // market-based from the supplier value 0.3 kg/kWh
  assert.ok(Math.abs(total(db, runId, "scope2_method = 'market'") - 5000 * 0.3) < 1e-9);
  // snapshot for the info button
  const snap = db.prepare('SELECT COUNT(*) n FROM calculation_run_factor WHERE run_id = ?').get(runId).n;
  assert.equal(snap, output.factors.length);
});

test('approved runs are frozen; a second approval needs a reason and keeps the old run', () => {
  const db = seededDb();
  const { runId } = runCalculation(db, 2025, { approveBy: 'David' });
  assert.throws(() => db.exec(`DELETE FROM calculation_result WHERE run_id = ${runId}`), /frozen/);
  assert.throws(() => db.exec(`UPDATE cost_result SET amount_eur = 0 WHERE run_id = ${runId}`), /frozen/);
  assert.throws(() => runCalculation(db, 2025, { approveBy: 'David' }), /--reason/);
  const second = runCalculation(db, 2025, { approveBy: 'David', reason: 'Lieferanten-EPD Stahl' });
  const runs = db.prepare('SELECT id, status FROM calculation_run ORDER BY id').all().map((r) => `${r.id}:${r.status}`);
  assert.deepEqual(runs, [`${runId}:superseded`, `${second.runId}:approved`]);
});

test('factor adjustments: immutable values, status flow, used by new runs only', () => {
  const db = seededDb();
  const first = runCalculation(db, 2025, { approveBy: 'David' });
  db.exec(`INSERT INTO factor_adjustment (id, factor_code, boundary, supplier_ref, valid_from_year, value, per_unit_code, reason, evidence, created_by)
           VALUES (1, 'steel_purchased.cradle_to_gate', 'lifecycle', 'supplier.green', 2025, 700, 't', 'EPD Elektrostahl', 'EPD-2025-17', 'David')`);
  assert.throws(() => db.exec('UPDATE factor_adjustment SET value = 1 WHERE id = 1'), /immutable/);
  assert.throws(() => db.exec('DELETE FROM factor_adjustment WHERE id = 1'), /withdraw/);
  assert.throws(() => db.exec("UPDATE factor_adjustment SET status = 'approved' WHERE id = 1"), /CHECK/);
  db.exec("UPDATE factor_adjustment SET status = 'approved', approved_by = 'David', approved_at = '2026-12-10T12:00:00Z' WHERE id = 1");

  const steelBefore = total(db, first.runId, "ghg_category_code = 's3_c01'");
  const second = runCalculation(db, 2025, { approveBy: 'David', reason: 'Lieferantenwert Stahl' });
  assert.equal(total(db, first.runId, "ghg_category_code = 's3_c01'"), steelBefore, 'old run unchanged');
  assert.equal(total(db, second.runId, "ghg_category_code = 's3_c01'"), 10 * 700);
  assert.equal(db.prepare('SELECT adjustment_id FROM calculation_run_adjustment WHERE run_id = ?').get(second.runId).adjustment_id, 1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM change_log WHERE table_name = 'factor_adjustment'").get().n, 2);

  // the info button text names the adjustment and the original value
  const tree = explainEmissions(second.input, second.output);
  const findLine = (e) => (e.emissionLine?.streamCode === 'purchase_steel' ? e : e.children.map(findLine).find(Boolean));
  const text = renderExplanation(findLine(tree), 'de').join('\n');
  assert.match(text, /Angepasster Faktor \(Original: 2\.861,583\)/);
  assert.match(text, /Grund: EPD Elektrostahl \(EPD-2025-17\)/);

  db.exec("UPDATE factor_adjustment SET status = 'withdrawn', withdrawn_reason = 'EPD abgelaufen' WHERE id = 1");
  assert.throws(() => db.exec("UPDATE factor_adjustment SET status = 'approved' WHERE id = 1"), /draft -> approved -> withdrawn/);
});

test('demo adjustment: low-carbon steel of Stahlwerk Nord counts with its own value', async () => {
  const { seedDemoAdjustments } = await import('../tools/seed-demo-adjustments.mjs');
  const db = seededDb();
  db.exec("UPDATE activity_record SET supplier_ref = 'supplier.stahlwerk_nord' WHERE stream_id = 4");
  assert.equal(seedDemoAdjustments(db), 1);
  assert.equal(seedDemoAdjustments(db), 0, 'idempotent');
  const { runId } = runCalculation(db, 2025);
  assert.equal(total(db, runId, "ghg_category_code = 's3_c01'"), 10 * 700);
});
