// Demo data generator for the "Musterwerk Metall GmbH" (AP6).
//
//   node db/demo/generate.mjs [output.sqlite]
//
// Builds a fresh SQLite file (schema from db/schema/) and fills it with
// deterministic, plausible activity data 2023-2026: hourly electricity
// (grid, PV, sub-meters, charging park), daily gas sub-meters, monthly
// invoices, logbooks and Scope 3 quantities. The same seed gives the same data.
// The generator never calculates emissions: that is the job of the core (AP5).

import { readFileSync, readdirSync, writeFileSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { rng, gauss, HOUR_MS, DAY_MS, iso, utc, berlinOffset, local, holidays, dayKind, solarSine, round } from './lib.mjs';
import {
  YEARS, STORY, ORG_UNITS, FLOOR_AREA_M2, SOURCES, STREAMS, CONTRACTS, PRICES,
  MATERIAL_PRICE_EUR_PER_T, MEASURES, MEASURE_NOTES, SCENARIOS, TARGETS,
} from './plant.mjs';

export const GENERATOR_VERSION = '1.1.0';
export const DEFAULT_SEED = 20231;
const SEED_TIMESTAMP = '2026-12-10T00:00:00Z';
const PV_SPECIFIC_YIELD = 960; // kWh per kWp and year, southern Germany

/** UTC instant of local (Europe/Berlin) midnight. */
export function localMidnight(y, m, d = 1) {
  const guess = utc(y, m, d);
  return guess - berlinOffset(guess - 2 * HOUR_MS) * HOUR_MS;
}
const localDateMs = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return localMidnight(y, m, d);
};
const yearIdx = (y) => YEARS.indexOf(y);
const prodIndex = (y) => STORY.productionT[y] / STORY.productionT[YEARS[0]];

/** Applies all schema migrations (db/schema/NNNN_*.sql) in order. */
export function applySchema(db) {
  const root = new URL('../schema/', import.meta.url);
  const files = readdirSync(root).filter((f) => /^\d{4}_.*\.sql$/.test(f)).sort();
  for (const f of files) {
    db.exec(readFileSync(new URL(f, root), 'utf8'));
  }
}

// ---------------------------------------------------------------------------
// 1. Calendar and weather per local day
// ---------------------------------------------------------------------------
function buildDays(rand) {
  const days = new Map();
  const holidaySets = Object.fromEntries(YEARS.map((y) => [y, holidays(y)]));
  let anomaly = 0;
  let cloud = 0;
  for (let ms = localMidnight(YEARS[0], 1, 1); ms < localMidnight(YEARS.at(-1) + 1, 1, 1); ms += DAY_MS) {
    const p = local(ms + 12 * HOUR_MS);
    if (days.has(p.dateKey)) continue;
    const doy = Math.floor((utc(p.year, p.month, p.day) - utc(p.year, 1, 1)) / DAY_MS);
    anomaly = 0.78 * anomaly + 2.1 * gauss(rand);
    cloud = 0.55 * cloud + 0.45 * gauss(rand);
    const tempMean = 10.2 - 9.6 * Math.cos((2 * Math.PI * (doy - 18)) / 365.25) + anomaly;
    const clearBase = 0.42 + 0.2 * -Math.cos((2 * Math.PI * (doy - 10)) / 365.25);
    const clear = Math.min(1, Math.max(0.06, clearBase + 0.22 * cloud));
    days.set(p.dateKey, { ...p, temp: tempMean, clear, kind: dayKind(p, holidaySets[p.year]) });
  }
  return days;
}

const prevDateKey = (dateKey) => iso(utc(...dateKey.split('-').map(Number)) - DAY_MS).slice(0, 10);
const nextDateKey = (dateKey) => iso(utc(...dateKey.split('-').map(Number)) + DAY_MS).slice(0, 10);

function pvKwpAt(dateKey) {
  let kwp = 0;
  for (const step of STORY.pv) if (dateKey >= step.from) kwp = step.kWp;
  return kwp;
}

// ---------------------------------------------------------------------------
// 2. Hourly electricity of the main plant
// ---------------------------------------------------------------------------
const CHARGE_WEIGHTS_WORK = { 6: 0.16, 7: 0.2, 8: 0.18, 9: 0.14, 10: 0.1, 11: 0.08, 12: 0.07, 13: 0.07 };

function shiftFactor(kind, prevKind, hour) {
  if (hour < 6) return prevKind === 'work' ? 0.45 : 0;
  if (hour < 14) return kind === 'work' ? 1 : kind === 'sat' ? 0.55 : 0;
  if (hour < 22) return kind === 'work' ? 0.95 : 0;
  return kind === 'work' ? 0.45 : 0;
}

function buildHourly(days, rand) {
  const start = localMidnight(YEARS[0], 1, 1);
  const end = localMidnight(YEARS.at(-1) + 1, 1, 1);
  const n = (end - start) / HOUR_MS;
  const s = Object.fromEntries(
    ['machining', 'compressed', 'extraction', 'paint', 'charging', 'heatPump', 'rest', 'pv', 'warehouse', 'tempHour']
      .map((k) => [k, new Float64Array(n)]),
  );
  const hpFrom = localDateMs(STORY.heatPumpFrom);

  // daily charging energy (fleet EVs + employees)
  const chargeDaily = new Map();
  for (const [key, d] of days) {
    const nEv = STORY.fleet.carsElectric[d.year];
    const nEmp = STORY.employeeEvs[d.year];
    const base = d.kind === 'work' ? nEv * 20 + nEmp * 9 : d.kind === 'sat' ? nEv * 4 + nEmp * 1.5 : nEv * 2 + nEmp * 0.5;
    chargeDaily.set(key, Math.max(0, base * (1 + 0.1 * gauss(rand))));
  }

  let pvRawSum = 0;
  for (let i = 0; i < n; i++) {
    const ms = start + i * HOUR_MS;
    const p = local(ms);
    const d = days.get(p.dateKey);
    const prev = days.get(prevDateKey(p.dateKey));
    const prevKind = prev ? prev.kind : 'off';
    const h = p.hour;
    const idx = prodIndex(d.year) ** 0.85;
    const shift = shiftFactor(d.kind, prevKind, h);
    const temp = d.temp + 4 * Math.sin((2 * Math.PI * (h - 9)) / 24);
    s.tempHour[i] = temp;
    const noise = (sd) => 1 + sd * gauss(rand);

    s.machining[i] = (40 + 780 * shift * idx) * noise(0.04);
    s.compressed[i] = (48 + 190 * shift * idx) * noise(0.05);
    s.extraction[i] = (12 + 80 * shift) * noise(0.03);
    const paintOn = (d.kind === 'work' && h >= 6 && h < 22) || (d.kind === 'sat' && h >= 6 && h < 14);
    s.paint[i] = (paintOn ? (d.kind === 'work' ? 225 : 110) * idx : 14) * noise(0.03);

    // charging park
    const eDay = chargeDaily.get(p.dateKey);
    let w = 0;
    if (d.kind === 'off') w = h >= 10 && h < 18 ? 1 / 8 : 0;
    else w = CHARGE_WEIGHTS_WORK[h] ?? 0;
    s.charging[i] = eDay * w;

    // heat pump (from 2026)
    if (ms >= hpFrom && temp < 15) {
      const setback = d.kind === 'off' || h < 5 || h >= 22 ? 0.7 : 1;
      const qTh = STORY.heatPumpShare * 32.8 * (15 - temp) * setback;
      const cop = Math.min(4.5, Math.max(2.0, 2.4 + 0.07 * temp));
      s.heatPump[i] = (qTh / cop) * noise(0.03);
    }

    // remaining loads (lighting, office/IT, furnace auxiliaries, HVAC, electric forklifts)
    const sun = solarSine(ms);
    const occupied = shift > 0 || (d.kind === 'work' && h >= 7 && h < 18);
    const lighting = occupied ? (sun < 0.12 ? 95 : 25) : 8;
    const office = 35 + (d.kind === 'work' && h >= 7 && h < 18 ? 70 : 0);
    const furnaceAux = d.kind === 'off' ? 30 : 60 * idx;
    const hvac = temp > 21 && h >= 8 && h < 20 ? (temp - 21) * 14 : 0;
    const forkliftNight = (h >= 22 && d.kind === 'work') || (h < 5 && prevKind === 'work');
    const forklift = forkliftNight ? 4 * STORY.fleet.forkliftsElectric[d.year] : 0;
    s.rest[i] = (lighting + office + furnaceAux + hvac + forklift) * noise(0.03);

    // PV, raw shape per kWp (scaled below)
    const cloudHour = Math.min(1.25, Math.max(0.2, 1 + 0.15 * gauss(rand)));
    s.pv[i] = sun > 0 ? sun ** 1.15 * d.clear * cloudHour : 0;
    pvRawSum += s.pv[i];

    // warehouse (billed monthly, modelled hourly)
    const whOn = (d.kind === 'work' && h >= 6 && h < 20) || (d.kind === 'sat' && h >= 6 && h < 12);
    s.warehouse[i] = (14 + (whOn ? (d.kind === 'work' ? 28 : 14) : 0) + (whOn && sun < 0.12 ? 9 : 0)) * noise(0.04);
  }

  // scale PV so the average specific yield matches PV_SPECIFIC_YIELD
  const scale = (PV_SPECIFIC_YIELD * YEARS.length) / pvRawSum;
  for (let i = 0; i < n; i++) {
    const p = local(start + i * HOUR_MS);
    s.pv[i] *= scale * pvKwpAt(p.dateKey);
  }

  // balance: consumption = sub-meters + rest; PV self-consumption first, then grid
  const out = {
    start, n,
    el_machining: s.machining, el_compressed_air: s.compressed, el_extraction: s.extraction,
    el_paint_line: s.paint, el_charging_park: s.charging, el_heat_pump: s.heatPump,
    el_consumption: new Float64Array(n), el_grid_import: new Float64Array(n),
    pv_generation: new Float64Array(n), pv_feed_in: new Float64Array(n),
    warehouse: s.warehouse,
  };
  for (let i = 0; i < n; i++) {
    // round sub-meters first so the derived total is consistent with stored values
    for (const k of ['el_machining', 'el_compressed_air', 'el_extraction', 'el_paint_line', 'el_charging_park', 'el_heat_pump']) {
      out[k][i] = round(out[k][i]);
    }
    const rest = round(s.rest[i]);
    const load = round(out.el_machining[i] + out.el_compressed_air[i] + out.el_extraction[i]
      + out.el_paint_line[i] + out.el_charging_park[i] + out.el_heat_pump[i] + rest);
    const pv = round(s.pv[i]);
    const self = Math.min(load, pv);
    out.el_consumption[i] = load;
    out.pv_generation[i] = pv;
    out.pv_feed_in[i] = round(pv - self);
    out.el_grid_import[i] = round(load - self);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 3. Daily gas
// ---------------------------------------------------------------------------
function buildDailyGas(days, rand) {
  const burnerFrom = STORY.burnerOptimisationFrom;
  const hpFrom = STORY.heatPumpFrom;
  const res = new Map();
  for (const [key, d] of days) {
    const idx = prodIndex(d.year);
    const companyHoliday = d.kind === 'off' && (d.month === 8 || d.month === 12 || d.month === 1);
    let furnace = d.kind === 'work' ? 34000 * idx : d.kind === 'sat' ? 21000 * idx : companyHoliday ? 7000 : 10000;
    if (key >= burnerFrom) furnace *= 1 - STORY.burnerSaving;
    furnace *= 1 + 0.04 * gauss(rand);
    const hdd = Math.max(0, 15 - d.temp);
    let heatingTh = 32.8 * 24 * hdd * (d.kind === 'off' ? 0.8 : 1);
    if (key >= hpFrom) heatingTh *= 1 - STORY.heatPumpShare;
    const heating = hdd > 0 ? (heatingTh / 0.9) * (1 + 0.05 * gauss(rand)) : 0; // boiler efficiency on Hs
    const rest = d.kind === 'work' ? 420 : 60; // canteen, hot water (only in main meter)
    const warehouse = hdd > 0 ? ((4.2 * 24 * Math.max(0, 14 - d.temp)) / 0.9) * (1 + 0.05 * gauss(rand)) : 0;
    res.set(key, { furnace: round(furnace, 0), heating: round(heating, 0), rest, warehouse });
  }
  return res;
}

// ---------------------------------------------------------------------------
// 4. Insert helpers
// ---------------------------------------------------------------------------
function monthsOf(year) {
  return Array.from({ length: 12 }, (_, i) => ({
    key: `${year}-${String(i + 1).padStart(2, '0')}`,
    start: localMidnight(year, i + 1, 1),
    end: i === 11 ? localMidnight(year + 1, 1, 1) : localMidnight(year, i + 2, 1),
  }));
}

function workShares(days, year) {
  const per = new Array(12).fill(0);
  for (const d of days.values()) {
    if (d.year !== year) continue;
    per[d.month - 1] += d.kind === 'work' ? 1 : d.kind === 'sat' ? 0.5 : 0;
  }
  const total = per.reduce((a, b) => a + b, 0);
  return per.map((x) => x / total);
}

const QUALITY_BY_ORIGIN = { meter: 'measured', invoice: 'measured', logbook: 'measured', supplier: 'measured', spend: 'measured', derived: 'calculated', survey: 'estimated' };

// ---------------------------------------------------------------------------
// 5. Main
// ---------------------------------------------------------------------------
export function generateDemo(db, { seed = DEFAULT_SEED } = {}) {
  const rand = rng(seed);
  const t = (k, de, en) => [k, de, en];
  const translations = [];
  const summary = { generator_version: GENERATOR_VERSION, seed, story: STORY.id, years: {} };
  const addSum = (code, year, q) => {
    summary.years[year] ??= {};
    summary.years[year][code] = (summary.years[year][code] ?? 0) + q;
  };

  db.exec('BEGIN');
  try {
    // organisation
    const insOrg = db.prepare('INSERT INTO org_unit (id, parent_id, kind, code, name_key, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
    ORG_UNITS.forEach((o, i) => {
      insOrg.run(o.id, o.parent, o.kind, o.code, `org.${o.code}`, i);
      translations.push(t(`org.${o.code}`, o.de, o.en));
    });
    const insMetric = db.prepare('INSERT INTO org_metric (org_unit_id, year, metric, value, unit_code, data_quality) VALUES (?, ?, ?, ?, ?, ?)');
    for (const y of YEARS) {
      insMetric.run(1, y, 'turnover', STORY.turnoverMEUR[y], 'MEUR', 'measured');
      insMetric.run(1, y, 'production_output', STORY.productionT[y], 't', 'measured');
      insMetric.run(1, y, 'employees_fte', STORY.employeesFTE[y], 'FTE', 'measured');
      for (const [org, m2] of Object.entries(FLOOR_AREA_M2)) insMetric.run(Number(org), y, 'floor_area', m2, 'm2', 'measured');
    }

    // sources
    const srcId = Object.fromEntries(SOURCES.map((s) => [s.code, s.id]));
    const insSrc = db.prepare(`INSERT INTO emission_source (id, parent_id, org_unit_id, ghg_category_code, code, name_key, role, scene_node, active_from, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    SOURCES.forEach((s, i) => {
      const parentId = s.parent ?? null;
      insSrc.run(s.id, parentId, s.org, s.cat, s.code, `source.${s.code}`, s.role ?? 'consumer', s.scene ?? null,
        s.activeFrom ? iso(localDateMs(s.activeFrom)) : null, i);
      translations.push(t(`source.${s.code}`, s.de, s.en));
    });

    // streams
    const streamId = {};
    const insStream = db.prepare(`INSERT INTO data_stream (id, source_id, code, activity_type, unit_code, origin_kind, resolution, part_of_stream_id, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    STREAMS.forEach((st, i) => { streamId[st.code] = 100 + i; });
    for (const st of STREAMS) {
      insStream.run(streamId[st.code], srcId[st.src], st.code, st.type, st.unit, st.origin, st.res,
        st.part ? streamId[st.part] : null, st.desc);
    }
    const streamByCode = Object.fromEntries(STREAMS.map((st) => [st.code, st]));

    // import batches
    db.prepare(`INSERT INTO import_batch (id, kind, file_name, created_at, created_by) VALUES (1, 'demo_seed', ?, ?, 'demo-generator')`)
      .run(`generate.mjs v${GENERATOR_VERSION} seed ${seed}`, SEED_TIMESTAMP);
    db.prepare(`INSERT INTO import_batch (id, kind, created_at, created_by) VALUES (2, 'manual', ?, 'Buchhaltung (Demo)')`)
      .run('2025-01-20T09:00:00Z');

    const insAct = db.prepare(`INSERT INTO activity_record (stream_id, period_start, period_end, quantity, unit_code, data_quality, spend_eur, supplier_ref, import_batch_id, note, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const record = (code, startMs, endMs, qty, opts = {}) => {
      const st = streamByCode[code];
      const quality = opts.quality ?? QUALITY_BY_ORIGIN[st.origin];
      const createdAt = opts.createdAt ?? iso(endMs);
      const r = insAct.run(streamId[code], iso(startMs), iso(endMs), qty, st.unit, quality, opts.spend ?? null,
        opts.supplier ?? null, opts.batch ?? 1, opts.note ?? null, createdAt);
      if (!opts.superseded) addSum(code, local(startMs).year, qty);
      return Number(r.lastInsertRowid);
    };

    // weather and hourly electricity
    const days = buildDays(rand);
    const hourly = buildHourly(days, rand);
    const outage = STORY.meterOutage;
    const outageStart = localDateMs(outage.from);
    const outageEnd = outageStart + outage.days * DAY_MS;
    const hourlyCodes = ['el_grid_import', 'el_consumption', 'el_machining', 'el_compressed_air', 'el_extraction',
      'el_paint_line', 'el_charging_park', 'el_heat_pump', 'pv_generation', 'pv_feed_in'];
    const hpFrom = localDateMs(STORY.heatPumpFrom);
    const peak = {};
    for (let i = 0; i < hourly.n; i++) {
      const ms = hourly.start + i * HOUR_MS;
      const end = ms + HOUR_MS;
      const year = local(ms).year;
      peak[year] = Math.max(peak[year] ?? 0, hourly.el_grid_import[i]);
      for (const code of hourlyCodes) {
        if (code === 'el_heat_pump' && ms < hpFrom) continue;
        let q = hourly[code][i];
        let opts;
        if (code === outage.stream && ms >= outageStart && ms < outageEnd) {
          q = hourly[code][i - 168]; // same hour one week earlier
          opts = { quality: 'estimated', note: 'Zählerausfall, ersetzt durch Wert der Vorwoche' };
        }
        record(code, ms, end, q, opts);
      }
    }

    // daily gas sub-meters and monthly invoices
    const gas = buildDailyGas(days, rand);
    const correction = STORY.invoiceCorrection;
    for (const y of YEARS) {
      const shares = workShares(days, y);
      const months = monthsOf(y);
      const idx = yearIdx(y);

      for (const m of months) {
        let main = 0;
        let wh = 0;
        let whEl = 0;
        for (const key of days.keys()) {
          if (!key.startsWith(m.key)) continue;
          const dayStart = localDateMs(key);
          const dayEnd = localDateMs(nextDateKey(key)); // 23 h or 25 h on DST days
          const g = gas.get(key);
          record('gas_furnace', dayStart, dayEnd, g.furnace);
          if (g.heating > 0) record('gas_heating', dayStart, dayEnd, g.heating);
          main += g.furnace + g.heating + g.rest;
          wh += g.warehouse;
        }
        for (let i = (m.start - hourly.start) / HOUR_MS; i < (m.end - hourly.start) / HOUR_MS; i++) whEl += hourly.warehouse[i];

        // gas main meter invoice (with one corrected invoice)
        if (m.key === correction.month) {
          const wrongId = record('gas_main', m.start, m.end, round(main * correction.wrongFactor, 0),
            { note: 'Ablesefehler des Versorgers', superseded: true });
          const fixId = record('gas_main', m.start, m.end, round(main, 0),
            { note: 'Korrekturrechnung', batch: 2, createdAt: '2025-01-20T09:00:00Z' });
          db.prepare('UPDATE activity_record SET superseded_by = ? WHERE id = ?').run(fixId, wrongId);
        } else {
          record('gas_main', m.start, m.end, round(main, 0));
        }
        record('gas_warehouse', m.start, m.end, round(wh, 0));
        record('el_warehouse', m.start, m.end, round(whEl, 0));
      }

      // monthly fuels, logbooks
      const f = STORY.fleet;
      const monthly = (annual, mi, sd = 0.06) => annual * shares[mi] * (1 + sd * gauss(rand));
      months.forEach((m, mi) => {
        record('fuel_cars_diesel', m.start, m.end, round(monthly(f.carsDiesel[y] * 1500, mi), 0));
        record('fuel_cars_petrol', m.start, m.end, round(monthly(f.carsPetrol[y] * 1875, mi), 0));
        record('fuel_vans_diesel', m.start, m.end, round(monthly(f.vansDiesel[y] * 2700, mi), 0));
        record('lpg_forklifts', m.start, m.end, round(monthly(f.forkliftsLpg[y] * 5000, mi), 0));
        record('diesel_generator', m.start, m.end, mi === 3 ? 360 : round(38 * (1 + 0.1 * gauss(rand)), 0),
          { note: mi === 3 ? 'Jährlicher Lasttest (4 h)' : 'Monatlicher Probelauf' });
      });

      // Scope 3: purchased goods, transport, waste (monthly)
      const prod = STORY.productionT[y];
      const steel = prod / 0.85;
      const alu = 600 * prodIndex(y);
      const paint = prod * 0.0072;
      const pack = prod * 0.046;
      const lowShare = STORY.steelSupplierLowCarbonShare[y];
      const travelSeason = [1, 1, 1.05, 1, 1.05, 1, 0.9, 0.4, 1.05, 1.1, 1.1, 0.6];
      const travelNorm = travelSeason.reduce((a, b) => a + b, 0);
      const travel = {
        travel_car: [165000, 178000, 172000, 168000][idx],
        travel_rail: [52000, 61000, 70000, 78000][idx],
        travel_air: [240000, 255000, 205000, 190000][idx],
      };
      months.forEach((m, mi) => {
        const share = shares[mi];
        if (share === 0) return;
        const steelM = steel * share * (1 + 0.05 * gauss(rand));
        const priceSteel = MATERIAL_PRICE_EUR_PER_T.steel[idx];
        if (lowShare > 0) {
          const low = steelM * lowShare;
          record('purchase_steel', m.start, m.end, round(low, 1), { supplier: 'supplier.stahlwerk_nord', spend: round(low * priceSteel * 1.12, 0) });
          record('purchase_steel', m.start, m.end, round(steelM - low, 1), { supplier: 'supplier.steel_market', spend: round((steelM - low) * priceSteel, 0) });
        } else {
          record('purchase_steel', m.start, m.end, round(steelM, 1), { supplier: 'supplier.steel_market', spend: round(steelM * priceSteel, 0) });
        }
        const aluM = alu * share * (1 + 0.08 * gauss(rand));
        const paintM = paint * share * (1 + 0.1 * gauss(rand));
        const packM = pack * share * (1 + 0.08 * gauss(rand));
        record('purchase_aluminium', m.start, m.end, round(aluM, 1), { spend: round(aluM * MATERIAL_PRICE_EUR_PER_T.aluminium[idx], 0) });
        record('purchase_paint', m.start, m.end, round(paintM, 2), { spend: round(paintM * MATERIAL_PRICE_EUR_PER_T.paint[idx], 0) });
        record('purchase_packaging', m.start, m.end, round(packM, 1), { spend: round(packM * MATERIAL_PRICE_EUR_PER_T.packaging[idx], 0) });
        record('tkm_inbound', m.start, m.end, round(steelM * 320 + aluM * 650 + paintM * 280 + packM * 120, 0));
        const prodM = prod * share;
        record('tkm_outbound', m.start, m.end, round(prodM * 410 * (1 + 0.04 * gauss(rand)), 0));
        record('waste_mixed', m.start, m.end, round(prodM * 0.0185 * (1 + 0.1 * gauss(rand)), 2));
        record('waste_hazardous', m.start, m.end, round(prodM * 0.0095 * (1 + 0.12 * gauss(rand)), 2));
        record('waste_metal_scrap', m.start, m.end, round((steelM + aluM) * 0.98 - prodM, 1));
      });
      months.forEach((m, mi) => {
        for (const [code, annual] of Object.entries(travel)) {
          record(code, m.start, m.end, round((annual * travelSeason[mi]) / travelNorm * (1 + 0.12 * gauss(rand)), 0));
        }
      });

      // yearly: commuting survey, end of life of sold products
      const yStart = localMidnight(y, 1, 1);
      const yEnd = localMidnight(y + 1, 1, 1);
      const commutePkm = STORY.employeesFTE[y] * 0.93 * 212 * 2 * 17.5;
      const carShare = [0.78, 0.76, 0.74, 0.72][idx];
      const surveyNote = `Pendlerumfrage ${y}, Rücklauf ${[38, 41, 44, 47][idx]} %, hochgerechnet`;
      record('commuting_car', yStart, yEnd, round(commutePkm * carShare, 0), { note: surveyNote });
      record('commuting_public', yStart, yEnd, round(commutePkm * (1 - carShare), 0), { note: surveyNote });
      record('eol_products', yStart, yEnd, prod, { note: 'Verkaufte Menge = Produktionsmenge' });
    }

    // refrigerant logbook
    for (const r of STORY.refrigerantRefills) {
      const s0 = localDateMs(r.date);
      record(`refrigerant_${r.gas}`, s0, s0 + DAY_MS, r.kg, { note: 'Nachfüllung bei Wartung (= Leckage)' });
    }

    // contracts and prices
    const insContract = db.prepare(`INSERT INTO energy_contract (id, org_unit_id, carrier, supplier, product, valid_from, valid_to, renewable_share, supplier_factor_kg_per_kwh, certificate_type, certificate_mwh)
      VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const c of CONTRACTS) {
      insContract.run(c.id, c.carrier, c.supplier, c.product, iso(localDateMs(c.from)), c.to ? iso(localDateMs(c.to)) : null,
        c.renewable, c.factor, c.cert, c.certMwh);
    }
    const insPrice = db.prepare(`INSERT INTO price (kind, activity_type, contract_id, valid_from, valid_to, value_eur, per_unit_code, is_scenario, source_note)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const pr of PRICES) {
      pr.v.forEach((v, i) => {
        if (v == null) return;
        const y = YEARS[i];
        insPrice.run(pr.kind, pr.type, pr.contract ?? null, iso(localMidnight(y, 1, 1)), iso(localMidnight(y + 1, 1, 1)), v, pr.unit, 0,
          `Demo-Annahme${pr.note ? ': ' + pr.note : ''}`);
      });
    }
    insPrice.run('carbon_ets2', null, null, iso(localMidnight(2028, 1, 1)), null, 60, 't', 1, 'Szenario-Annahme EU-ETS 2 ab 2028');

    // measures, scenarios, targets
    const insMeasure = db.prepare(`INSERT INTO measure (id, name_key, source_id, start_year, capex_eur, opex_delta_eur_per_year, activity_change_json, lifetime_years)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const m of MEASURES) {
      insMeasure.run(m.id, `measure.${m.key}`, srcId[m.src], m.start, m.capex, m.opex, JSON.stringify({ implemented: m.done, effects: m.effects, ...(m.story ? { story: m.story } : {}) }), m.life);
      translations.push(t(`measure.${m.key}`, m.de, m.en));
    }
    for (const [k, n] of Object.entries(MEASURE_NOTES)) translations.push(t(`measure_note.${k}`, n.de, n.en));
    const insScenario = db.prepare('INSERT INTO scenario (id, name_key, config_set_id) VALUES (?, ?, 1)');
    const insSm = db.prepare('INSERT INTO scenario_measure (scenario_id, measure_id) VALUES (?, ?)');
    for (const sc of SCENARIOS) {
      insScenario.run(sc.id, sc.key);
      for (const mid of sc.measures) insSm.run(sc.id, mid);
      translations.push(t(sc.key, sc.de, sc.en));
    }
    const insTarget = db.prepare('INSERT INTO target (id, name_key, scopes, base_year, target_year, reduction_pct) VALUES (?, ?, ?, ?, ?, ?)');
    for (const tg of TARGETS) {
      insTarget.run(tg.id, tg.key, tg.scopes, tg.base, tg.year, tg.pct);
      translations.push(t(tg.key, tg.de, tg.en));
    }

    // decided 2026-12-10: target path is measured location-based (without certificates)
    db.prepare(`INSERT INTO config_value (config_set_id, key, value_json) VALUES (1, 'target_scope2_method', '"location"')`).run();

    // translations
    const insT = db.prepare('INSERT INTO translation (key, lang, text) VALUES (?, ?, ?)');
    for (const [k, de, en] of translations) { insT.run(k, 'de', de); insT.run(k, 'en', en); }

    db.prepare(`INSERT INTO schema_meta (key, value) VALUES ('demo_generator', ?)`).run(JSON.stringify({ version: GENERATOR_VERSION, seed, story: STORY.id }));
    db.exec('COMMIT');

    // summary: rounded annual totals and a few plausibility figures
    for (const y of YEARS) {
      const ys = summary.years[y];
      for (const k of Object.keys(ys)) ys[k] = round(ys[k], 1);
      ys.peak_grid_kw = round(peak[y], 1);
      ys.pv_self_consumption_pct = round((100 * (ys.pv_generation - ys.pv_feed_in)) / ys.pv_generation, 1);
    }
    return summary;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const repo = new URL('../../', import.meta.url);
  const out = process.argv[2] ?? fileURLToPath(new URL('data/demo/musterwerk-metall.sqlite', repo));
  mkdirSync(dirname(out), { recursive: true });
  if (existsSync(out)) rmSync(out);
  const db = new DatabaseSync(out);
  db.exec('PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;');
  applySchema(db);
  const t0 = Date.now();
  const summary = generateDemo(db);
  db.exec('VACUUM');
  db.close();
  writeFileSync(new URL('data/demo/annual-totals.json', repo), JSON.stringify(summary, null, 2) + '\n');
  console.log(`Demo-Datenbank geschrieben: ${out} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}
