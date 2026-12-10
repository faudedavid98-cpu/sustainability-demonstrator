// Checks for the factor library (AP4). Runs without dependencies: `node --test db/tests/`
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { buildAll } from '../tools/build-factor-sets.mjs';
import { applySchema, importSet, listSetFiles } from '../tools/import-factors.mjs';

const factorsDir = new URL('../../data/factors/', import.meta.url);
const readJson = (rel) => JSON.parse(readFileSync(new URL(rel, factorsDir), 'utf8'));
const codes = readJson('codes.json').codes;
const inventoryCodes = codes.filter((c) => (c.purpose ?? 'inventory') === 'inventory');

// Activity types for which no free source is wired up yet (open point, see docs/entscheidungen.md).
const KNOWN_GAPS = ['paint_purchased', 'waste_hazardous'];

function freshDb() {
  const db = new DatabaseSync(':memory:');
  applySchema(db);
  return db;
}

function importAll(db) {
  for (const f of listSetFiles()) importSet(db, readFileSync(f, 'utf8'));
}

test('committed sets are exactly reproducible from the original publisher files', () => {
  for (const { file, json } of buildAll()) {
    assert.equal(readFileSync(new URL(`sets/${file}`, factorsDir), 'utf8'), json, `sets/${file} is out of date`);
  }
});

test('factor codes are unique and point to existing categories and units', () => {
  const db = freshDb();
  const cats = new Set(db.prepare('SELECT code FROM ghg_category').all().map((r) => r.code));
  const units = new Set(db.prepare('SELECT code FROM unit').all().map((r) => r.code));
  const seen = new Set();
  for (const c of codes) {
    assert.ok(!seen.has(c.code), `duplicate code ${c.code}`);
    seen.add(c.code);
    assert.ok(cats.has(c.category), `${c.code}: unknown category ${c.category}`);
    assert.ok(units.has(c.unit), `${c.code}: unknown unit ${c.unit}`);
    assert.ok(c.code.startsWith(`${c.activity_type}.`), `${c.code}: code must start with its activity type`);
  }
});

test('all sets import, re-import is a no-op', () => {
  const db = freshDb();
  importAll(db);
  const n = db.prepare('SELECT COUNT(*) n FROM emission_factor').get().n;
  assert.ok(n > 100);
  for (const f of listSetFiles()) assert.equal(importSet(db, readFileSync(f, 'utf8')).status, 'unchanged');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM emission_factor').get().n, n);
});

test('a changed file under an existing version is refused', () => {
  const db = freshDb();
  importAll(db);
  const set = JSON.parse(readFileSync(listSetFiles().find((f) => String(f).endsWith('uba-2.1.json')), 'utf8'));
  set.factors[0].value *= 1.1;
  assert.throws(() => importSet(db, JSON.stringify(set)), /eingefroren/);
});

test('a factor code cannot change its meaning in a new version', () => {
  const db = freshDb();
  importAll(db);
  const set = JSON.parse(readFileSync(listSetFiles().find((f) => String(f).endsWith('uba-2.1.json')), 'utf8'));
  set.version = '9.9-test';
  set.factors = set.factors.filter((f) => f.code === 'natural_gas.combustion').map((f) => ({ ...f, per_unit_code: 'm3' }));
  set.factor_count = set.factors.length;
  assert.throws(() => importSet(db, JSON.stringify(set)), /Bedeutung weicht/);
  assert.equal(db.prepare(`SELECT COUNT(*) n FROM factor_set WHERE version = '9.9-test'`).get().n, 0, 'rolled back');
});

test('factor sets are frozen, also once a calculation run uses them', () => {
  const db = freshDb();
  importAll(db);
  assert.throws(() => db.exec(`UPDATE factor_set SET title = 'x' WHERE id = 1`), /immutable/);
  assert.throws(() => db.exec('DELETE FROM factor_set WHERE id = 1'), /cannot be deleted/);
  db.exec(`INSERT INTO calculation_run (id, reporting_year, config_set_id, engine_version) VALUES (1, 2024, 1, 'test');
           INSERT INTO calculation_run_factor_set VALUES (1, 1);`);
  assert.throws(() => db.exec(`
    INSERT INTO emission_factor (factor_set_id, code, activity_type, valid_year, gas, value, per_unit_code, boundary)
    VALUES (1, 'natural_gas.combustion', 'natural_gas', 2024, 'CO2', 1, 'kWh', 'combustion')`), /frozen/);
});

test('gas split rows are clean: CO2e only with GWP basis, CH4 marked fossil, one valid year per code and set', () => {
  const db = freshDb();
  importAll(db);
  assert.equal(db.prepare(`SELECT COUNT(*) n FROM emission_factor WHERE gas = 'CO2e' AND gwp_basis IS NULL`).get().n, 0);
  assert.equal(db.prepare(`SELECT COUNT(*) n FROM emission_factor WHERE gas = 'CH4' AND gas_detail IS NOT 'fossil'`).get().n, 0);
  const mixed = db.prepare(`
    SELECT factor_set_id, code FROM emission_factor GROUP BY factor_set_id, code
    HAVING COUNT(DISTINCT valid_year) > 1
        OR (SUM(gas = 'CO2e') > 0 AND SUM(gas <> 'CO2e' AND gas <> 'HFC') > 0)`).all();
  assert.deepEqual(mixed, [], 'a code is either gas-split or CO2e, never both (no double counting)');
});

test('every reporting year has a factor for every activity type, apart from the known gaps', () => {
  const db = freshDb();
  importAll(db);
  const policy = JSON.parse(db.prepare(`SELECT value_json v FROM config_value WHERE config_set_id = 1 AND key = 'factor_sets_by_year'`).get().v);
  for (const [year, sets] of Object.entries(policy)) {
    const ids = sets.map(([publisher, version]) => {
      const row = db.prepare('SELECT id FROM factor_set WHERE publisher = ? AND version = ?').get(publisher, version);
      assert.ok(row, `${year}: set ${publisher} ${version} is not imported`);
      return row.id;
    });
    const covered = new Set(db.prepare(`SELECT DISTINCT code FROM emission_factor WHERE factor_set_id IN (${ids.join(',')})`).all().map((r) => r.code));
    const missing = inventoryCodes.filter((c) => !covered.has(c.code)).map((c) => c.activity_type);
    assert.deepEqual([...new Set(missing)].sort(), KNOWN_GAPS, `${year}: coverage changed`);
    // a code must not come from two sets of the same year
    const dup = db.prepare(`SELECT code FROM emission_factor WHERE factor_set_id IN (${ids.join(',')})
                            GROUP BY code HAVING COUNT(DISTINCT factor_set_id) > 1`).all();
    assert.deepEqual(dup, [], `${year}: code delivered by two sets`);
  }
});

test('refrigerant blends add up and use gases with an AR6 GWP', () => {
  const db = freshDb();
  const blends = db.prepare('SELECT blend, SUM(mass_share) s FROM refrigerant_component GROUP BY blend').all();
  for (const b of blends) assert.ok(Math.abs(b.s - 1) < 1e-9, `${b.blend} shares sum to ${b.s}`);
  const missing = db.prepare(`SELECT component FROM refrigerant_component
                              WHERE component NOT IN (SELECT gas FROM gwp_value WHERE gwp_set = 'AR6')`).all();
  assert.deepEqual(missing, []);
});

test('funding factors (BAFA) stay out of the inventory', () => {
  const db = freshDb();
  importAll(db);
  const funding = db.prepare(`SELECT publisher, version FROM factor_set WHERE purpose = 'funding'`).all();
  assert.ok(funding.some((s) => s.publisher === 'BAFA'), 'BAFA set is imported as funding');
  const policy = db.prepare(`SELECT value_json v FROM config_value WHERE key = 'factor_sets_by_year'`).get().v;
  for (const s of funding) assert.ok(!policy.includes(`"${s.publisher}","${s.version}"`), `${s.publisher} must not be used for the inventory`);
  const leaked = db.prepare(`SELECT f.code FROM emission_factor f JOIN factor_set s ON s.id = f.factor_set_id
                             WHERE s.purpose = 'inventory' AND f.code LIKE '%.funding_%'`).all();
  assert.deepEqual(leaked, []);
});
