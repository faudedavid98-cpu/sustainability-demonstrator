// Builds the curated factor sets (data/factors/sets/*.json) from the publishers' original files.
//
//   node db/tools/build-factor-sets.mjs          write sets/*.json
//   node db/tools/build-factor-sets.mjs --check  fail if a committed set differs from a fresh build
//
// Deterministic: same original file + same recipe/mapping => byte-identical set file.
// The tool only copies and relabels published values. It never computes emissions;
// the only arithmetic is the plausibility check of published CO2e against the gas split.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readZip } from './lib/zip.mjs';
import { readSheet } from './lib/xlsx.mjs';

const factorsDir = new URL('../../data/factors/', import.meta.url);
const readJson = (rel) => JSON.parse(readFileSync(new URL(rel, factorsDir), 'utf8'));
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// AR5 GWP100 without climate-carbon feedback, as used by UBA and DESNZ for their CO2e columns.
const AR5 = { CO2: 1, CH4: 28, N2O: 265 };
const PLAUSIBILITY_TOLERANCE = 0.015;

const UNIT_MAP = { kWh: 'kWh', l: 'l', t: 't', tkm: 'tkm', km: 'km', pkm: 'pkm', m3: 'm3', kg: 'kg', tonnes: 't', litres: 'l' };

export function buildAll() {
  const codes = new Map(readJson('codes.json').codes.map((c) => [c.code, c]));
  const recipes = readdirSync(new URL('recipes/', factorsDir)).filter((f) => f.endsWith('.json')).sort();
  return recipes.map((file) => {
    const recipe = readJson(`recipes/${file}`);
    const set = buildSet(recipe, codes);
    return { file: file, json: JSON.stringify(set, null, 2) + '\n' };
  });
}

function buildSet(recipe, codes) {
  let factors;
  if (recipe.raw_file) {
    const actual = sha256(readFileSync(new URL(`raw/${recipe.raw_file}`, factorsDir)));
    if (actual !== recipe.raw_sha256) {
      throw new Error(`${recipe.raw_file}: checksum ${actual} does not match recipe (${recipe.raw_sha256})`);
    }
  }
  if (recipe.format === 'manual') {
    // Values typed from a publication without a machine-readable table (e.g. BAFA PDF);
    // source_ref names table and row, the original file is kept in raw/ for review.
    factors = recipe.factors.map((f) => row(recipe, codes, f.code, {
      gas: f.gas, gas_detail: f.gas_detail ?? null, value: f.value, unit: f.unit,
      valid_year: recipe.reference_year, source_ref: f.source_ref, note: f.note ?? null, gwp_basis: null,
    }));
  } else {
    const raw = readFileSync(new URL(`raw/${recipe.raw_file}`, factorsDir));
    const mapping = readJson(`mappings/${recipe.mapping}.json`).factors;
    factors = recipe.format === 'uba_csv_zip' ? fromUba(recipe, codes, raw, mapping)
      : recipe.format === 'desnz_flat_xlsx' ? fromDesnz(recipe, codes, raw, mapping)
      : (() => { throw new Error(`unknown format ${recipe.format}`); })();
  }
  factors.sort((a, b) => a.code.localeCompare(b.code) || a.gas.localeCompare(b.gas));
  const { format, mapping, factors: _manual, ...meta } = recipe;
  return { ...meta, factor_count: factors.length, factors };
}

function row(recipe, codes, code, f) {
  const def = codes.get(code);
  if (!def) throw new Error(`${recipe.publisher} ${recipe.version}: unknown factor code ${code} (add it to codes.json first)`);
  if ((def.purpose ?? 'inventory') !== recipe.purpose) {
    throw new Error(`${recipe.publisher} ${recipe.version}: ${code} is a ${def.purpose ?? 'inventory'} code, set is ${recipe.purpose}`);
  }
  const unit = UNIT_MAP[f.unit];
  if (unit !== def.unit) {
    throw new Error(`${recipe.publisher} ${recipe.version}: ${code} has unit ${f.unit}, codes.json expects ${def.unit}`);
  }
  if (!Number.isFinite(f.value) || f.value < 0) throw new Error(`${code} ${f.gas}: invalid value ${f.value}`);
  return {
    code,
    activity_type: def.activity_type,
    region: recipe.region,
    valid_year: f.valid_year,
    gas: f.gas,
    gas_detail: f.gas_detail ?? null,
    value: f.value,
    per_unit_code: unit,
    boundary: def.boundary,
    scope2_method: def.scope2_method ?? null,
    gwp_basis: f.gas === 'CO2e' ? f.gwp_basis : null,
    source_ref: f.source_ref,
    note: f.note || null,
  };
}

// ---- UBA: flat CSV inside a zip. Columns: ID;Scope;Level 1..8;THG;Einheit;Wert;Bezugsjahr;Veröffentlichungsjahr;Quelle;Anmerkungen
function fromUba(recipe, codes, raw, mapping) {
  const zip = readZip(raw);
  const name = zip.names().find((n) => /uba_liste_ef_f.*\.csv$/.test(n) && !n.includes('changelog'));
  const lines = zip.read(name).toString('utf8').split(/\r?\n/);
  const header = lines[0];
  if (!header.includes(`Version: ${recipe.version}`)) throw new Error(`UBA file header does not state version ${recipe.version}`);
  const byId = new Map();
  for (const line of lines.slice(2)) {
    const c = line.split(';');
    if (c.length >= 17 && c[0]) byId.set(c[0], c);
  }
  const GAS = { 'kg CO2e': 'CO2e', 'kg CO2': 'CO2', 'kg CH4': 'CH4', 'kg N2O': 'N2O' };
  const POS = { 1: 'CO2e', 2: 'CO2', 3: 'CH4', 4: 'N2O' };
  const out = [];
  for (const [code, group] of Object.entries(mapping)) {
    const cells = {};
    for (const pos of [1, 2, 3, 4]) {
      const c = byId.get(`${group}_${pos}`);
      if (!c) throw new Error(`UBA ${recipe.version}: ${group}_${pos} (${code}) not found`);
      const labelled = GAS[c[10]];
      // The position in the ID is authoritative; a deviating label is a known publisher typo
      // (e.g. "kg N2O" on a CO2 row) and is recorded in the note.
      cells[POS[pos]] = { c, labelMismatch: labelled !== POS[pos] ? c[10] : null };
    }
    const num = (s) => (s === '' ? NaN : Number(s.replace(',', '.')));
    const values = Object.fromEntries(Object.entries(cells).map(([g, { c }]) => [g, num(c[12])]));
    for (const g of ['CO2', 'CH4', 'N2O']) {
      if (!Number.isFinite(values[g])) throw new Error(`UBA ${recipe.version}: ${code} has no ${g} value`);
    }
    const recalculated = values.CO2 + AR5.CH4 * values.CH4 + AR5.N2O * values.N2O;
    const deviation = Math.abs(recalculated - values.CO2e) / values.CO2e;
    if (deviation > PLAUSIBILITY_TOLERANCE) {
      // Gas split contradicts the publisher's own CO2e: keep only the published CO2e (AR5), marked.
      const { c } = cells.CO2e;
      out.push(row(recipe, codes, code, {
        gas: 'CO2e', gwp_basis: recipe.gwp_basis, value: values.CO2e, unit: c[11],
        valid_year: c[13] ? Number(c[13]) : recipe.reference_year,
        source_ref: `UBA-Liste v${recipe.version}, ID ${c[0]}`,
        note: [c[16]?.trim(), `Gasaufteilung der Quelle unplausibel (weicht ${(deviation * 100).toFixed(1)} % vom veröffentlichten CO2e ab), daher nur CO2e nach ${recipe.gwp_basis} übernommen`].filter(Boolean).join('; '),
      }));
      continue;
    }
    for (const g of ['CO2', 'CH4', 'N2O']) {
      const { c, labelMismatch } = cells[g];
      const notes = [c[16]?.trim(), labelMismatch ? `Quelle beschriftet die Zeile mit "${labelMismatch}"` : null].filter(Boolean);
      out.push(row(recipe, codes, code, {
        gas: g,
        gas_detail: g === 'CH4' ? 'fossil' : null,
        value: values[g],
        unit: c[11],
        valid_year: c[13] ? Number(c[13]) : recipe.reference_year,
        source_ref: `UBA-Liste v${recipe.version}, ID ${c[0]}`,
        note: notes.join('; '),
      }));
    }
  }
  return out;
}

// ---- DESNZ: flat xlsx, sheet "Factors by Category". Columns: ID, Scope, Level 1-4, Column Text, UOM, GHG/Unit, value
function fromDesnz(recipe, codes, raw, mapping) {
  const rows = readSheet(raw, 'Factors by Category');
  const header = rows.find((r) => r[0] === 'ID');
  const year = recipe.reference_year;
  if (header?.[9] !== `GHG Conversion Factor ${year}`) throw new Error(`DESNZ file is not the ${year} set`);
  const byId = new Map(rows.filter((r) => typeof r[0] === 'string').map((r) => [r[0], r]));
  return Object.entries(mapping).map(([code, m]) => {
    const r = byId.get(m.id);
    if (!r) throw new Error(`DESNZ: ${m.id} (${code}) not found`);
    if (r[8] !== 'kg CO2e') throw new Error(`DESNZ: ${m.id} is ${r[8]}, expected kg CO2e`);
    return row(recipe, codes, code, {
      gas: 'CO2e', gwp_basis: recipe.gwp_basis, value: r[9], unit: r[7], valid_year: year,
      source_ref: `DESNZ ${year} flat file, ID ${m.id} (${[r[2], r[3], r[4], r[6]].filter(Boolean).join(' > ')})`,
      note: m.note,
    });
  });
}

const outName = (file) => file; // sets/<same name as recipe>

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check');
  let failed = false;
  for (const { file, json } of buildAll()) {
    const target = new URL(`sets/${outName(file)}`, factorsDir);
    if (check) {
      const same = existsSync(target) && readFileSync(target, 'utf8') === json;
      console.log(`${same ? 'ok  ' : 'DIFF'} sets/${file}`);
      failed ||= !same;
    } else {
      writeFileSync(target, json);
      console.log(`wrote sets/${file}`);
    }
  }
  if (failed) process.exit(1);
}
