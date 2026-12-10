// Prints the target path and the measure calculator for a scenario (AP18).
//
//   node db/tools/scenario.mjs <db-file> [--scenario <id>] [--measures 6,7,8] [--co2-price <€/t>] [--grid-2030 <kg/kWh>] [--json]
//
// Needs approved calculation runs (db/tools/calculate.mjs). Nothing is written.

import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { calculateScenario } from '../../packages/core/src/index.ts';
import { loadScenarioInput } from './lib/scenario-input.mjs';

export function runScenario(db, opts = {}) {
  const si = loadScenarioInput(db, opts);
  return { si, out: calculateScenario(si) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : null;
  };
  if (!args[0]) {
    console.error('Aufruf: node db/tools/scenario.mjs <db-datei> [--scenario <id>] [--measures 6,7] [--co2-price 100] [--grid-2030 0.25] [--json]');
    process.exit(2);
  }
  const db = new DatabaseSync(args[0], { readOnly: true });
  const num = (v) => (v === null ? undefined : Number(v));
  const { out } = runScenario(db, {
    scenarioId: num(opt('--scenario')),
    enabledMeasureIds: opt('--measures') !== null ? opt('--measures').split(',').filter(Boolean).map(Number) : undefined,
    carbonPriceEurPerT: num(opt('--co2-price')),
    gridLocationKgPerKwhEnd: num(opt('--grid-2030')),
  });
  if (args.includes('--json')) {
    console.log(JSON.stringify(out, null, 2));
    process.exit(0);
  }
  const t = (kg) => (kg / 1000).toLocaleString('de-DE', { maximumFractionDigits: 0 });
  const eur = (v) => (v === null ? '–' : Math.round(v).toLocaleString('de-DE'));
  console.log('Jahr  Art        Scope1  S2 standort  S2 markt  Scope3   Energie €   CO2-Preis €  Maßnahmen');
  for (const y of out.years) {
    const c = y.costs;
    console.log(
      `${y.year}  ${y.kind.padEnd(9)} ${t(y.totals.scope1).padStart(7)} ${t(y.totals.scope2Location).padStart(11)} ${t(y.totals.scope2Market).padStart(9)} ${t(y.totals.scope3).padStart(7)} ${(c ? eur(c.energyEur) : '').padStart(11)} ${(c ? eur(c.carbonEur) : '').padStart(12)}  ${y.activeMeasureIds.join(',')}`,
    );
  }
  for (const tg of out.targets) {
    console.log(
      `Ziel ${tg.nameKey}: Basis ${tg.baseYear} ${t(tg.baseKg)} t, Ziel ${tg.targetYear} ${t(tg.targetKg)} t, Szenario ${t(tg.valueAtTargetYearKg ?? 0)} t (${tg.reductionAchievedPct?.toFixed(1)} %), Lücke ${t(tg.gapKg ?? 0)} t, erreicht: ${tg.reached ? 'ja' : 'nein'}`,
    );
  }
  console.log('\nMaßnahme                         an  ab    S1+2 t/a  S3 t/a   Kosten Δ €/a  Amort. J.  €/t CO2e  BAFA t CO2');
  for (const m of out.measures) {
    if (m.implemented) continue;
    const s12 = m.co2eKg.scope1 + m.co2eKg.scope2Location;
    console.log(
      `${m.nameKey.padEnd(32)} ${m.enabled ? 'x ' : '  '} ${m.startYear}  ${t(s12).padStart(8)} ${t(m.co2eKg.scope3).padStart(7)} ${eur(m.annualCostDeltaEur).padStart(13)} ${(m.paybackYears?.toFixed(1) ?? '–').padStart(9)} ${eur(m.abatementCostEurPerT).padStart(9)} ${(m.fundingCo2SavingKg === null ? '–' : t(m.fundingCo2SavingKg)).padStart(10)}`,
    );
  }
  if (out.issues.length) console.log('\nHinweise:', out.issues.map((i) => `${i.code}${i.measureId ? ` (M${i.measureId})` : ''}`).join(', '));
}
