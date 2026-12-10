// Checks for the demo data (AP6): completeness, balances, plausibility, determinism.
// Run: node --test db/tests/*.test.mjs
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { applySchema, generateDemo } from '../demo/generate.mjs';

let db;
let summary;

before(() => {
  db = new DatabaseSync(':memory:');
  applySchema(db);
  summary = generateDemo(db);
});

const all = (sql, ...p) => db.prepare(sql).all(...p);
const get = (sql, ...p) => db.prepare(sql).get(...p);
const HOURS_2023_2026 = (365 * 3 + 366) * 24;

test('generation is deterministic and matches data/demo/annual-totals.json', () => {
  const committed = JSON.parse(readFileSync(new URL('../../data/demo/annual-totals.json', import.meta.url), 'utf8'));
  assert.deepEqual(JSON.parse(JSON.stringify(summary)), committed,
    'run `node db/demo/generate.mjs` and commit data/demo/annual-totals.json');
});

test('hourly streams are complete (2023-2026, local time)', () => {
  const rows = all(`SELECT s.code, COUNT(*) n FROM activity_record a JOIN data_stream s ON s.id = a.stream_id
                    WHERE s.resolution = 'hour' GROUP BY s.code`);
  for (const r of rows) {
    const expected = r.code === 'el_heat_pump' ? 365 * 24 : HOURS_2023_2026;
    assert.equal(r.n, expected, r.code);
  }
  assert.equal(rows.length, 10);
});

test('no negative quantities, every period is positive', () => {
  assert.equal(get('SELECT COUNT(*) n FROM activity_record WHERE quantity < 0').n, 0);
});

test('electricity balance per hour: consumption = grid import + PV - feed-in', () => {
  const bad = get(`
    WITH q AS (
      SELECT a.period_start p, s.code c, a.quantity v FROM activity_record a JOIN data_stream s ON s.id = a.stream_id
      WHERE s.code IN ('el_consumption','el_grid_import','pv_generation','pv_feed_in'))
    SELECT COUNT(*) n FROM (
      SELECT p, SUM(CASE c WHEN 'el_consumption' THEN v WHEN 'el_grid_import' THEN -v
                           WHEN 'pv_generation' THEN -v ELSE v END) diff
      FROM q GROUP BY p) WHERE ABS(diff) > 0.15`).n;
  assert.equal(bad, 0);
});

test('sub-meters never exceed their parent stream (no double counting possible)', () => {
  const hourlyOver = get(`
    WITH sub AS (
      SELECT a.period_start p, SUM(a.quantity) v FROM activity_record a JOIN data_stream s ON s.id = a.stream_id
      WHERE s.part_of_stream_id = (SELECT id FROM data_stream WHERE code = 'el_consumption')
      GROUP BY a.period_start),
    parent AS (
      SELECT a.period_start p, a.quantity v FROM activity_record a JOIN data_stream s ON s.id = a.stream_id
      WHERE s.code = 'el_consumption')
    SELECT COUNT(*) n FROM sub JOIN parent USING (p) WHERE sub.v > parent.v + 0.01`).n;
  assert.equal(hourlyOver, 0, 'electricity sub-meters');
  for (const y of [2023, 2024, 2025, 2026]) {
    const ys = summary.years[y];
    assert.ok(ys.gas_furnace + ys.gas_heating < ys.gas_main, `gas sub-meters ${y}`);
  }
});

test('totals are plausible for a 400-employee metal parts supplier', () => {
  for (const [y, s] of Object.entries(summary.years)) {
    const kwp = y === '2023' ? 400 : y === '2024' ? 675 : 950; // 2024: extension in July
    assert.ok(s.el_grid_import > 6e6 && s.el_grid_import < 11e6, `grid import ${y}`);
    assert.ok(s.gas_main > 9e6 && s.gas_main < 14e6, `gas ${y}`);
    assert.ok(s.pv_generation / kwp > 850 && s.pv_generation / kwp < 1100, `PV yield ${y}`);
    assert.ok(s.peak_grid_kw > 1200 && s.peak_grid_kw < 2600, `peak ${y}`);
    assert.ok(s.purchase_steel > 10000 && s.purchase_steel < 14000, `steel ${y}`);
  }
  // storyline: heat pump replaces most of the gas heating in 2026
  assert.ok(summary.years[2026].gas_heating < 0.4 * summary.years[2025].gas_heating);
  assert.ok(summary.years[2026].el_heat_pump > 0);
});

test('data quality story: one corrected invoice and one estimated meter gap', () => {
  const sup = all('SELECT id, superseded_by FROM activity_record WHERE superseded_by IS NOT NULL');
  assert.equal(sup.length, 1);
  const est = get(`SELECT COUNT(*) n FROM activity_record a JOIN data_stream s ON s.id = a.stream_id
                   WHERE s.code = 'el_machining' AND a.data_quality = 'estimated'`).n;
  assert.equal(est, 72);
  const qualities = all('SELECT DISTINCT data_quality q FROM activity_record ORDER BY q').map((r) => r.q);
  assert.deepEqual(qualities, ['calculated', 'estimated', 'measured']);
});

test('every name key has German and English text', () => {
  const missing = get(`
    WITH keys AS (
      SELECT name_key k FROM org_unit UNION SELECT name_key FROM emission_source
      UNION SELECT name_key FROM measure UNION SELECT name_key FROM scenario UNION SELECT name_key FROM target)
    SELECT COUNT(*) n FROM keys WHERE (SELECT COUNT(*) FROM translation t WHERE t.key = keys.k) <> 2`).n;
  assert.equal(missing, 0);
});

test('activity types match the codes agreed with AP4', () => {
  const agreed = new Set(['natural_gas', 'diesel', 'petrol', 'lpg', 'electricity_grid', 'electricity_pv',
    'refrigerant_r410a', 'refrigerant_r32', 'steel_purchased', 'aluminium_purchased', 'paint_purchased',
    'packaging_purchased', 'tkm_road', 'waste_mixed', 'waste_hazardous', 'waste_metal_scrap',
    'business_travel_car', 'business_travel_rail', 'business_travel_air', 'commuting_car', 'commuting_public',
    'eol_steel_products', 'electricity_consumption', 'electricity_pv_feed_in']);
  for (const { t } of all('SELECT DISTINCT activity_type t FROM data_stream')) assert.ok(agreed.has(t), t);
});

test('every relevant GHG category has at least one source with data', () => {
  const empty = all(`
    SELECT c.code FROM ghg_category c WHERE c.is_relevant = 1 AND c.code <> 's3_c03'
      AND NOT EXISTS (SELECT 1 FROM emission_source s JOIN data_stream d ON d.source_id = s.id
                      JOIN activity_record a ON a.stream_id = d.id WHERE s.ghg_category_code = c.code)`);
  assert.deepEqual(empty, [], 's3_c03 is derived from Scope 1/2 by the core');
});

test('target path counts Scope 2 location-based (decision 2026-12-10)', () => {
  const v = get(`SELECT value_json v FROM config_value WHERE config_set_id = 1 AND key = 'target_scope2_method'`).v;
  assert.equal(JSON.parse(v), 'location');
  assert.equal(get('SELECT COUNT(*) n FROM target').n, 2);
});
