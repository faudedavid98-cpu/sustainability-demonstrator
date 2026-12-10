// Checks for the app data export (AP9): the committed snapshot app/src/data/demo-data.json
// matches a fresh export of the demo database, and the scenario on the snapshot equals the
// scenario on the full database (records summed per year are enough).
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { applySchema, generateDemo } from '../demo/generate.mjs';
import { importSet, listSetFiles } from '../tools/import-factors.mjs';
import { seedDemoAdjustments } from '../tools/seed-demo-adjustments.mjs';
import { ensureAssignments, runCalculation } from '../tools/calculate.mjs';
import { buildAppData, sumRecordsForYear } from '../tools/export-app-data.mjs';
import { loadScenarioInput } from '../tools/lib/scenario-input.mjs';
import { calculateScenario, calculateYear, recalculateFactors, yearTotals } from '../../packages/core/src/index.ts';
import { loadInput } from '../tools/lib/calc-input.mjs';

let db;
let fresh;

before(() => {
  db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  applySchema(db);
  generateDemo(db);
  for (const f of listSetFiles()) importSet(db, readFileSync(f, 'utf8'));
  seedDemoAdjustments(db);
  ensureAssignments(db, '2000-01-01T00:00:00Z');
  for (const year of [2023, 2024, 2025, 2026]) runCalculation(db, year, { approveBy: 'Demo' });
  fresh = buildAppData(db);
});

test('committed app snapshot matches a fresh export (run db/tools/export-app-data.mjs)', () => {
  const committed = JSON.parse(readFileSync(new URL('../../app/src/data/demo-data.json', import.meta.url), 'utf8'));
  assert.deepEqual(committed.years, fresh.years);
  for (const [i, y] of fresh.yearData.entries()) {
    const sum = (d) => d.output.emissions.reduce((s, b) => s + b.co2eKg, 0);
    const cost = (d) => d.output.costs.reduce((s, c) => s + c.amountEur, 0);
    assert.ok(Math.abs(sum(committed.yearData[i]) - sum(y)) < 1e-6, `CO2e ${y.year}`);
    assert.ok(Math.abs(cost(committed.yearData[i]) - cost(y)) < 1e-6, `costs ${y.year}`);
  }
  assert.deepEqual(committed.scenario.measures, JSON.parse(JSON.stringify(fresh.scenario.measures)));
  assert.deepEqual(committed.translations, fresh.translations);
});

test('scenario on the snapshot equals the scenario on the full database', () => {
  for (const settings of [{ scenarioId: 2 }, { scenarioId: 3, carbonPriceEurPerT: 120, gridLocationKgPerKwhEnd: 0.2 }]) {
    const full = calculateScenario(loadScenarioInput(db, settings));
    const sc = fresh.scenario.scenarios.find((s) => s.id === settings.scenarioId);
    const snap = calculateScenario({
      ...fresh.scenario,
      settings: {
        enabledMeasureIds: sc.measureIds,
        carbonPriceEurPerT: settings.carbonPriceEurPerT ?? null,
        gridLocationKgPerKwhEnd: settings.gridLocationKgPerKwhEnd ?? null,
        internalCarbonPriceEurPerT: null,
      },
    });
    assert.deepEqual(snap.years, full.years);
    assert.deepEqual(snap.measures.map((m) => [m.co2eKg, m.annualCostDeltaEur]), full.measures.map((m) => [m.co2eKg, m.annualCostDeltaEur]));
  }
});

test('summed records keep the yearly quantity per stream and supplier', () => {
  const input = {
    reportingYear: 2025,
    config: { timeZone: 'Europe/Berlin' },
    records: [
      { id: 1, streamId: 7, periodStart: '2024-12-31T23:00:00Z', periodEnd: '2025-01-31T23:00:00Z', quantity: 10, supplierRef: null },
      { id: 2, streamId: 7, periodStart: '2025-01-31T23:00:00Z', periodEnd: '2025-02-28T23:00:00Z', quantity: 5, supplierRef: null },
      { id: 3, streamId: 7, periodStart: '2025-01-31T23:00:00Z', periodEnd: '2025-02-28T23:00:00Z', quantity: 2, supplierRef: 'S' },
      { id: 4, streamId: 7, periodStart: '2025-12-31T23:00:00Z', periodEnd: '2026-01-31T23:00:00Z', quantity: 99, supplierRef: null },
    ],
  };
  const out = sumRecordsForYear(input);
  assert.equal(out.length, 2);
  assert.equal(out.find((r) => r.supplierRef === null).quantity, 15);
  assert.equal(out.find((r) => r.supplierRef === 'S').quantity, 2);
});

test('library export holds every set, factor, code and adjustment', () => {
  const lib = fresh.library;
  assert.equal(lib.sets.length, db.prepare('SELECT count(*) AS n FROM factor_set').get().n);
  assert.equal(lib.factors.length, db.prepare('SELECT count(*) AS n FROM emission_factor').get().n);
  assert.ok(lib.sets.some((s) => s.purpose === 'funding'), 'BAFA set marked as funding');
  assert.ok(lib.codes.some((c) => c.code === 'steel_purchased.cradle_to_gate'));
  assert.equal(lib.adjustments.length, 1);
  assert.equal(lib.adjustments[0].status, 'approved');
  assert.ok(lib.suppliers.some((s) => s.supplierRef === 'supplier.stahlwerk_nord'));
});

test('a factor adjustment on the snapshot (no records) equals a full calculation on the database (AP17)', () => {
  const year = 2026;
  const { input: full } = loadInput(db, year);
  const snap = fresh.yearData.find((y) => y.year === year);
  const extra = [
    {
      id: 1000001, factorCode: 'electricity_grid.location', boundary: 'combustion', scope2Method: 'location', supplierRef: null,
      validFromYear: year, validToYear: null, gas: 'CO2e', gasDetail: null, value: 0.25, perUnitCode: 'kWh', gwpBasis: null,
      reason: 'Test', evidence: null, createdBy: 'A', createdAt: '2026-12-10T12:00:00Z', approvedBy: 'B', approvedAt: '2026-12-10T12:00:00Z',
    },
    {
      id: 1000002, factorCode: 'natural_gas.combustion', boundary: 'combustion', scope2Method: null, supplierRef: null,
      validFromYear: year, validToYear: null, gas: 'CO2e', gasDetail: null, value: 0.18, perUnitCode: 'kWh', gwpBasis: null,
      reason: 'Test', evidence: null, createdBy: 'A', createdAt: '2026-12-10T12:00:00Z', approvedBy: 'B', approvedAt: '2026-12-10T12:00:00Z',
    },
  ];
  const expected = calculateYear({ ...full, adjustments: [...full.adjustments, ...extra] });
  const actual = recalculateFactors({ ...snap.input, adjustments: [...snap.input.adjustments, ...extra] }, snap.output);
  const close = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b)), `${what}: ${a} vs ${b}`);
  const te = yearTotals(expected);
  const ta = yearTotals(actual);
  for (const k of ['scope1', 'scope2Location', 'scope2Market', 'scope3']) close(ta[k], te[k], k);
  const sumCost = (o, kind) => o.costs.filter((c) => c.costKind === kind).reduce((s, c) => s + c.amountEur, 0);
  for (const kind of ['carbon_behg', 'carbon_internal', 'energy_work', 'energy_capacity']) close(sumCost(actual, kind), sumCost(expected, kind), kind);
  assert.equal(actual.emissions.length, expected.emissions.length);
  assert.ok(ta.scope2Location < yearTotals(snap.output).scope2Location, 'lower grid factor lowers Scope 2');
});
