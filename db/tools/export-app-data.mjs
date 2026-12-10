// Exports everything the kiosk app needs from a company database into one JSON
// file (AP9). The app runs the calculation core itself on this snapshot:
// derivations for the info button and the live scenario calculation.
//
//   node db/tools/export-app-data.mjs <db-file> [<out-file>]
//
// Default out-file: app/src/data/demo-data.json. Needs approved runs (db/tools/calculate.mjs).
// Nothing is estimated here: each year's output is calculateYear(input), identical to the stored run.
// Raw records are dropped (explanations work on monthly buckets); the scenario reference
// year keeps one summed record per stream and supplier, which is all the scenario needs.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { calculateYear, localMidnightUtcMs } from '../../packages/core/src/index.ts';
import { loadInput, readConfig } from './lib/calc-input.mjs';
import { loadScenarioInput, readActuals } from './lib/scenario-input.mjs';

export const APP_DATA_VERSION = 2;

/** One record per stream and supplier covering exactly the local calendar year. */
export function sumRecordsForYear(input) {
  const tz = input.config.timeZone;
  const year = input.reportingYear;
  const from = localMidnightUtcMs(year, 1, 1, tz);
  const to = localMidnightUtcMs(year + 1, 1, 1, tz);
  const sums = new Map();
  for (const r of input.records) {
    const s = Date.parse(r.periodStart);
    const e = Date.parse(r.periodEnd);
    const overlap = Math.min(e, to) - Math.max(s, from);
    if (overlap <= 0 || e <= s) continue;
    const k = `${r.streamId}|${r.supplierRef ?? ''}`;
    const agg = sums.get(k) ?? { ...r, quantity: 0, spendEur: null, recordCount: 0 };
    agg.quantity += r.quantity * (overlap / (e - s));
    agg.recordCount += 1;
    sums.set(k, agg);
  }
  const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
  let id = 1;
  return [...sums.values()].map(({ recordCount: _n, ...r }) => ({ ...r, id: id++, periodStart: iso(from), periodEnd: iso(to) }));
}

function readTranslations(db) {
  const out = { de: {}, en: {} };
  for (const r of db.prepare('SELECT key, lang, text FROM translation ORDER BY key').all()) {
    if (out[r.lang]) out[r.lang][r.key] = r.text;
  }
  return out;
}

function readOrgName(db) {
  const r = db.prepare("SELECT name_key AS k FROM org_unit WHERE parent_id IS NULL ORDER BY id LIMIT 1").get();
  return r?.k ?? null;
}

/**
 * The whole factor library for the in-app library view (AP17): every imported set
 * (incl. BAFA funding values), every factor row, the code catalogue, all adjustments
 * with their status history, and which suppliers deliver which stream.
 */
export function readLibrary(db) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const catalogue = JSON.parse(readFileSync(`${root}/data/factors/codes.json`, 'utf8')).codes;
  return {
    sets: db
      .prepare(
        `SELECT id, publisher, title, version, url, license, reference_year AS referenceYear, region, purpose, published_on AS publishedOn
         FROM factor_set ORDER BY id`,
      )
      .all()
      .map((r) => ({ ...r })),
    factors: db
      .prepare(
        `SELECT id, factor_set_id AS factorSetId, code, activity_type AS activityType, region, valid_year AS validYear, gas,
                gas_detail AS gasDetail, value, per_unit_code AS perUnitCode, boundary, scope2_method AS scope2Method,
                gwp_basis AS gwpBasis, source_ref AS sourceRef, note
         FROM emission_factor ORDER BY id`,
      )
      .all()
      .map((r) => ({ ...r })),
    codes: catalogue.map((c) => ({ code: c.code, activityType: c.activity_type, unit: c.unit, boundary: c.boundary, categoryCode: c.category, descriptionDe: c.de })),
    adjustments: db
      .prepare(
        `SELECT id, factor_code AS factorCode, boundary, scope2_method AS scope2Method, supplier_ref AS supplierRef,
                valid_from_year AS validFromYear, valid_to_year AS validToYear, gas, gas_detail AS gasDetail, value,
                per_unit_code AS perUnitCode, gwp_basis AS gwpBasis, reason, evidence, status, created_by AS createdBy,
                created_at AS createdAt, approved_by AS approvedBy, approved_at AS approvedAt, withdrawn_reason AS withdrawnReason
         FROM factor_adjustment ORDER BY id`,
      )
      .all()
      .map((r) => ({ ...r })),
    suppliers: db
      .prepare(
        `SELECT DISTINCT stream_id AS streamId, supplier_ref AS supplierRef FROM activity_record
         WHERE supplier_ref IS NOT NULL AND superseded_by IS NULL ORDER BY 1, 2`,
      )
      .all()
      .map((r) => ({ ...r })),
  };
}

export function buildAppData(db) {
  const cfg = readConfig(db);
  const actuals = readActuals(db);
  if (actuals.length === 0) throw new Error('Keine freigegebenen Rechenläufe: erst db/tools/calculate.mjs ausführen');
  const years = actuals.map((a) => a.year).sort((a, b) => a - b);

  const yearData = years.map((year) => {
    const { input } = loadInput(db, year);
    const output = calculateYear(input);
    return { year, input: { ...input, records: [] }, output };
  });

  // Scenario input without the scenario settings (the app sets them live).
  const si = loadScenarioInput(db);
  const scenario = {
    reference: { input: { ...si.reference.input, records: sumRecordsForYear(si.reference.input) }, output: si.reference.output },
    actuals: si.actuals,
    targets: si.targets,
    measures: si.measures,
    endYear: si.endYear,
    fundingFactors: si.fundingFactors,
    fundingConversions: si.fundingConversions,
    scenarios: db
      .prepare('SELECT s.id, s.name_key AS nameKey, group_concat(sm.measure_id) AS ids FROM scenario s LEFT JOIN scenario_measure sm ON sm.scenario_id = s.id GROUP BY s.id ORDER BY s.id')
      .all()
      .map((s) => ({ id: s.id, nameKey: s.nameKey, measureIds: s.ids ? s.ids.split(',').map(Number).sort((a, b) => a - b) : [] })),
    measureSources: Object.fromEntries(
      db.prepare('SELECT m.id, s.code FROM measure m LEFT JOIN emission_source s ON s.id = m.source_id').all().map((r) => [r.id, r.code]),
    ),
  };

  return {
    version: APP_DATA_VERSION,
    $comment: 'Generated by db/tools/export-app-data.mjs from the demo database. Do not edit by hand.',
    companyNameKey: readOrgName(db),
    years,
    config: {
      scope2TotalMethod: cfg.scope2_total_method ?? 'location',
      targetScope2Method: cfg.target_scope2_method ?? 'location',
      internalCarbonPriceEurPerT: cfg.internal_carbon_price_eur_per_t ?? 0,
    },
    translations: readTranslations(db),
    yearData,
    scenario,
    library: readLibrary(db),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dbFile, outArg] = process.argv.slice(2);
  if (!dbFile) {
    console.error('Aufruf: node db/tools/export-app-data.mjs <db-datei> [<ausgabe.json>]');
    process.exit(2);
  }
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const outFile = resolve(outArg ?? `${root}/app/src/data/demo-data.json`);
  const db = new DatabaseSync(dbFile, { readOnly: true });
  const data = buildAppData(db);
  mkdirSync(dirname(outFile), { recursive: true });
  const json = JSON.stringify(data);
  writeFileSync(outFile, json);
  console.log(`App-Daten geschrieben: ${outFile} (${(json.length / 1e6).toFixed(1)} MB, Jahre ${data.years.join(', ')})`);
}
