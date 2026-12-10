// Runs the calculation core for one reporting year and stores the result as a
// calculation run (monthly rows plus a factor snapshot for the info button).
//
//   node db/tools/calculate.mjs <db-file> <year> [--approve <name> [--reason <text>]]
//
// Without --approve the run stays a draft. Approving freezes it. If the year
// already has an approved run, the new one replaces it only with a reason
// (decision 2026-12-10: re-calculation only on purpose, old run stays visible).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { calculateYear, deriveAssignments, ENGINE_VERSION, yearCalendar } from '../../packages/core/src/index.ts';
import { loadInput } from './lib/calc-input.mjs';

const repo = new URL('../../', import.meta.url);

export function readFactorCodes() {
  return JSON.parse(readFileSync(new URL('data/factors/codes.json', repo), 'utf8')).codes;
}

/**
 * Creates default factor assignments for streams that have none yet
 * (rule in packages/core/src/assignments.ts). Existing assignments are kept.
 */
export function ensureAssignments(db, validFrom) {
  const streams = db.prepare(`SELECT id, source_id AS sourceId, code, activity_type AS activityType, unit_code AS unitCode,
    origin_kind AS originKind, resolution, part_of_stream_id AS partOfStreamId FROM data_stream`).all().map((r) => ({ ...r }));
  const sources = db.prepare(`SELECT id, parent_id AS parentId, org_unit_id AS orgUnitId, ghg_category_code AS ghgCategoryCode, code,
    name_key AS nameKey, role, sort_order AS sortOrder FROM emission_source`).all().map((r) => ({ ...r }));
  const assigned = new Set(db.prepare('SELECT DISTINCT stream_id AS id FROM factor_assignment').all().map((r) => r.id));
  const drafts = deriveAssignments(streams.filter((s) => !assigned.has(s.id)), sources, readFactorCodes(), validFrom);
  const ins = db.prepare(`INSERT INTO factor_assignment (stream_id, factor_code, boundary, result_category_code, scope2_method, valid_from, valid_to)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  for (const d of drafts) ins.run(d.streamId, d.factorCode, d.boundary, d.resultCategoryCode, d.scope2Method, d.validFrom, d.validTo);
  return drafts.length;
}

/** Calculates a year and writes a new run. Returns { runId, output }. */
export function runCalculation(db, year, { approveBy = null, reason = null, configSetId, scenarioPrices = false } = {}) {
  const { input, configSetId: cfgId } = loadInput(db, year, { configSetId, scenarioPrices });
  const output = calculateYear(input);
  const current = db.prepare("SELECT id FROM calculation_run WHERE reporting_year = ? AND status = 'approved'").get(year);
  if (approveBy && current && !reason) throw new Error(`${year} hat schon einen freigegebenen Rechenlauf (${current.id}); Neuberechnung nur mit --reason`);

  db.exec('BEGIN');
  try {
    const { lastInsertRowid } = db
      .prepare(`INSERT INTO calculation_run (reporting_year, config_set_id, engine_version, status, reason, issues_json, config_json)
                VALUES (?, ?, ?, 'draft', ?, ?, ?)`)
      .run(year, cfgId, ENGINE_VERSION, reason, JSON.stringify(output.issues), JSON.stringify(output.config));
    const runId = Number(lastInsertRowid);
    const linkSet = db.prepare('INSERT INTO calculation_run_factor_set (run_id, factor_set_id) VALUES (?, ?)');
    for (const s of input.factorSets) linkSet.run(runId, s.id);
    const linkAdj = db.prepare('INSERT INTO calculation_run_adjustment (run_id, adjustment_id) VALUES (?, ?)');
    const usedAdj = new Set(output.factors.map((f) => f.provenance.adjustment?.id).filter((id) => id != null));
    for (const id of [...usedAdj].sort((a, b) => a - b)) linkAdj.run(runId, id);
    const insFactor = db.prepare('INSERT INTO calculation_run_factor (run_id, factor_key, factor_json) VALUES (?, ?, ?)');
    const gasRow = new Map();
    for (const f of output.factors) {
      insFactor.run(runId, f.key, JSON.stringify(f));
      for (const g of f.gases) gasRow.set(`${f.key}|${g.key}`, { factorId: g.factorId, adjustmentId: f.provenance.adjustment?.id ?? null, contractId: f.provenance.contract?.id ?? null });
    }

    const cal = monthBounds(input);
    const insResult = db.prepare(`INSERT INTO calculation_result (run_id, month, stream_id, allocation_stream_id, is_allocated, source_id, org_unit_id,
        ghg_category_code, scope2_method, period_start, period_end, factor_key, emission_factor_id, adjustment_id, contract_id, gas,
        quantity, quantity_unit, quantity_in_factor_unit, gas_kg, gwp, co2e_kg, record_count, qty_measured, qty_calculated, qty_estimated)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const b of output.emissions) {
      const ref = gasRow.get(`${b.factorKey}|${b.gasKey}`);
      const [ps, pe] = cal(b.month);
      insResult.run(runId, b.month, b.streamId, b.allocationStreamId, b.allocated ? 1 : 0, b.sourceId, b.orgUnitId, b.categoryCode,
        b.scope2Method, ps, pe, b.factorKey, ref?.factorId ?? null, ref?.adjustmentId ?? null, ref?.contractId ?? null, b.gas,
        b.quantity, b.quantityUnit, b.quantityInFactorUnit, b.gasKg, b.gwp, b.co2eKg, b.recordCount,
        b.quality.measured, b.quality.calculated, b.quality.estimated);
    }
    const insCost = db.prepare(`INSERT INTO cost_result (run_id, source_id, org_unit_id, cost_kind, price_id, period_start, period_end,
        amount_eur, month, stream_id, basis_quantity, basis_unit, unit_price_eur, is_shadow) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const c of output.costs) {
      const [ps, pe] = cal(c.month);
      insCost.run(runId, c.sourceId, c.orgUnitId, c.costKind, c.priceId, ps, pe, c.amountEur, c.month, c.streamId, c.basisQuantity,
        c.basisUnit, c.unitPriceEur, c.isShadow ? 1 : 0);
    }
    db.prepare('UPDATE config_set SET locked = 1 WHERE id = ? AND locked = 0').run(cfgId);

    if (approveBy) {
      if (current) db.prepare("UPDATE calculation_run SET status = 'superseded' WHERE id = ?").run(current.id);
      db.prepare("UPDATE calculation_run SET status = 'approved', approved_by = ?, approved_at = strftime('%Y-%m-%dT%H:%M:%SZ','now') WHERE id = ?")
        .run(approveBy, runId);
    }
    db.exec('COMMIT');
    return { runId, output, input };
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

/** month 'YYYY-MM' -> [period_start, period_end] in UTC (local month boundaries). */
function monthBounds(input) {
  const cal = yearCalendar(input.reportingYear, input.config.timeZone);
  const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
  return (month) => {
    const m = Number(month.slice(5)) - 1;
    return [iso(cal.monthStartsMs[m]), iso(cal.monthStartsMs[m + 1])];
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const [dbFile, yearArg] = args;
  const opt = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : null;
  };
  if (!dbFile || !yearArg) {
    console.error('Aufruf: node db/tools/calculate.mjs <db-datei> <jahr|alle> [--approve <name> [--reason <text>]]');
    process.exit(2);
  }
  const db = new DatabaseSync(dbFile);
  db.exec('PRAGMA foreign_keys = ON');
  const added = ensureAssignments(db, '2000-01-01T00:00:00Z');
  if (added) console.log(`${added} Faktor-Zuordnungen angelegt`);
  const years = yearArg === 'alle'
    ? Object.keys(JSON.parse(db.prepare("SELECT value_json FROM config_value WHERE key = 'factor_sets_by_year' ORDER BY config_set_id DESC").get().value_json)).map(Number)
    : [Number(yearArg)];
  for (const year of years) {
    const { runId, output } = runCalculation(db, year, { approveBy: opt('--approve'), reason: opt('--reason') });
    const t = (pred) => (output.emissions.filter(pred).reduce((s, b) => s + b.co2eKg, 0) / 1000).toFixed(1);
    console.log(`${year}: Lauf ${runId}, Scope 1 ${t((b) => b.scope === 1)} t, Scope 2 standortbasiert ${t((b) => b.scope2Method === 'location')} t, ` +
      `marktbasiert ${t((b) => b.scope2Method === 'market')} t, Scope 3 ${t((b) => b.scope === 3)} t, Hinweise ${output.issues.length}`);
  }
}
