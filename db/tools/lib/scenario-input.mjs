// Reads everything the scenario calculation (packages/core/src/scenario.ts) needs
// from a company database: measures, targets, actual totals of the approved runs,
// BAFA funding factors. The reference year itself is recalculated by the core
// (deterministic, identical to the stored run).

import { calculateYear } from '../../../packages/core/src/index.ts';
import { loadInput, readConfig } from './calc-input.mjs';

/**
 * Heating values (net calorific value) to convert stream quantities to kWh Hi for
 * the BAFA funding factors. Source: EBeV 2030, Anlage 2, Teil 4 (Standardwerte):
 * natural gas Hi/Hs 0.903; diesel 0.845 t/1000 l × 42.8 GJ/t; petrol 0.755 t/1000 l
 * × 43.5 GJ/t; LPG 46.0 GJ/t. 1 GJ = 277.78 kWh.
 */
export const FUNDING_CONVERSIONS = [
  { activityType: 'natural_gas', fromUnit: 'kWh', kwhHiPerUnit: 0.903, sourceRef: 'EBeV 2030 Anl. 2 Teil 4 Nr. 6 (Hi/Hs 0,903)' },
  { activityType: 'diesel', fromUnit: 'l', kwhHiPerUnit: (0.845 * 42.8 * 1000) / 3600, sourceRef: 'EBeV 2030 Anl. 2 Teil 4 Nr. 3a (0,845 t/1000 l, 42,8 GJ/t)' },
  { activityType: 'petrol', fromUnit: 'l', kwhHiPerUnit: (0.755 * 43.5 * 1000) / 3600, sourceRef: 'EBeV 2030 Anl. 2 Teil 4 Nr. 1 (0,755 t/1000 l, 43,5 GJ/t)' },
  { activityType: 'lpg', fromUnit: 'kg', kwhHiPerUnit: 46.0 / 3.6, sourceRef: 'EBeV 2030 Anl. 2 Teil 4 Nr. 5a (46,0 GJ/t)' },
];

/** Totals per approved run (kg CO2e), from the stored monthly results. */
export function readActuals(db) {
  const rows = db
    .prepare(
      `SELECT cr.reporting_year AS year, c.scope AS scope, r.scope2_method AS method, sum(r.co2e_kg) AS kg
       FROM calculation_result r
       JOIN calculation_run cr ON cr.id = r.run_id AND cr.status = 'approved'
       JOIN ghg_category c ON c.code = r.ghg_category_code
       GROUP BY 1, 2, 3 ORDER BY 1`,
    )
    .all();
  const byYear = new Map();
  for (const r of rows) {
    const t = byYear.get(r.year) ?? { year: r.year, scope1: 0, scope2Location: 0, scope2Market: 0, scope3: 0 };
    if (r.scope === 1) t.scope1 += r.kg;
    else if (r.scope === 3) t.scope3 += r.kg;
    else if (r.method === 'market') t.scope2Market += r.kg;
    else t.scope2Location += r.kg;
    byYear.set(r.year, t);
  }
  return [...byYear.values()];
}

export function readMeasures(db) {
  return db
    .prepare(
      `SELECT m.id, m.name_key AS nameKey, s.code AS sourceCode, m.start_year AS startYear, m.capex_eur AS capexEur,
              m.opex_delta_eur_per_year AS opexEurPerYear, m.lifetime_years AS lifetimeYears, m.activity_change_json AS json
       FROM measure m LEFT JOIN emission_source s ON s.id = m.source_id ORDER BY m.id`,
    )
    .all()
    .map(({ json, ...m }) => {
      const change = JSON.parse(json);
      return { ...m, implemented: !!change.implemented, effects: change.effects ?? [] };
    });
}

export function readTargets(db, scope2Method) {
  return db
    .prepare('SELECT id, name_key AS nameKey, scopes, base_year AS baseYear, target_year AS targetYear, reduction_pct AS reductionPct FROM target ORDER BY id')
    .all()
    .map((t) => ({ ...t, scopes: t.scopes.split(',').map(Number), scope2Method }));
}

export function readScenarios(db) {
  return db
    .prepare('SELECT s.id, s.name_key AS nameKey, group_concat(sm.measure_id) AS ids FROM scenario s LEFT JOIN scenario_measure sm ON sm.scenario_id = s.id GROUP BY s.id ORDER BY s.id')
    .all()
    .map((s) => ({ id: s.id, nameKey: s.nameKey, measureIds: s.ids ? s.ids.split(',').map(Number).sort((a, b) => a - b) : [] }));
}

export function readFundingFactors(db) {
  return db
    .prepare(
      `SELECT f.id, f.factor_set_id AS factorSetId, f.code, f.activity_type AS activityType, f.region, f.valid_year AS validYear, f.gas,
              f.gas_detail AS gasDetail, f.value, f.per_unit_code AS perUnitCode, f.boundary, f.scope2_method AS scope2Method,
              f.gwp_basis AS gwpBasis, f.source_ref AS sourceRef, f.note
       FROM emission_factor f JOIN factor_set s ON s.id = f.factor_set_id WHERE s.purpose = 'funding' ORDER BY f.id`,
    )
    .all()
    .map((r) => ({ ...r }));
}

/**
 * Builds the ScenarioInput. Reference year = latest year with an approved run.
 * settings: { enabledMeasureIds?, scenarioId?, carbonPriceEurPerT?, gridLocationKgPerKwhEnd?, internalCarbonPriceEurPerT? }
 */
export function loadScenarioInput(db, settings = {}) {
  const cfg = readConfig(db);
  const actuals = readActuals(db);
  if (actuals.length === 0) throw new Error('Keine freigegebenen Rechenläufe: erst db/tools/calculate.mjs ausführen');
  const refYear = Math.max(...actuals.map((a) => a.year));
  const { input } = loadInput(db, refYear, { scenarioPrices: true });
  const output = calculateYear(input);
  const measures = readMeasures(db);
  const scenarios = readScenarios(db);
  let enabled = settings.enabledMeasureIds;
  if (!enabled) {
    const sc = scenarios.find((s) => s.id === (settings.scenarioId ?? 2)) ?? scenarios[scenarios.length - 1];
    enabled = sc ? sc.measureIds : measures.map((m) => m.id);
  }
  return {
    reference: { input, output },
    actuals,
    targets: readTargets(db, cfg.target_scope2_method ?? 'location'),
    measures,
    endYear: cfg.target_path_end_year ?? 2030,
    settings: {
      enabledMeasureIds: enabled,
      carbonPriceEurPerT: settings.carbonPriceEurPerT ?? null,
      gridLocationKgPerKwhEnd: settings.gridLocationKgPerKwhEnd ?? null,
      internalCarbonPriceEurPerT: settings.internalCarbonPriceEurPerT ?? null,
    },
    fundingFactors: readFundingFactors(db),
    fundingConversions: FUNDING_CONVERSIONS,
  };
}
