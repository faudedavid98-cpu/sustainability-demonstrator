// Derivations for the info button in the scenario screen (AP18).
// Same idea as explain.ts: every number unfolds to its parts, down to
// "Δ quantity × factor of the reference year". The reference year itself is
// explained by explainEmissions (node id 'actual:<year>' points there).

import type { Scope2Method } from './model.ts';
import { formatNumber, type Lang } from './render.ts';
import { gridRatioFor, scopeValue, type CostDeltaLine, type DeltaLine, type ScenarioOutput } from './scenario.ts';

export type ScenarioExplanationKind =
  | 'scenario_total'
  | 'actual'
  | 'grid_assumption'
  | 'measure'
  | 'delta_line'
  | 'target_point'
  | 'measure_result'
  | 'cost_line'
  | 'carbon_cost'
  | 'opex'
  | 'payback'
  | 'abatement'
  | 'funding';

export interface ScenarioExplanation {
  id: string;
  kind: ScenarioExplanationKind;
  labelKey: string;
  value: number;
  unit: 'kg CO2e' | 'EUR' | 'years' | 'EUR/t';
  children: ScenarioExplanation[];
  line: DeltaLine | null;
  costLine: CostDeltaLine | null;
  /** Numbers of a formula (target path, payback, grid assumption, carbon price). */
  params: Record<string, number | string>;
}

const node = (p: Partial<ScenarioExplanation> & Pick<ScenarioExplanation, 'id' | 'kind' | 'labelKey' | 'value' | 'unit'>): ScenarioExplanation => ({
  children: [],
  line: null,
  costLine: null,
  params: {},
  ...p,
});

const inScopes = (l: DeltaLine, scopes: (1 | 2 | 3)[], method: Scope2Method) =>
  scopes.includes(l.scope) && (l.scope !== 2 || l.scope2Method === method);

/**
 * CO2e of one scenario year for the given scopes:
 * actual reference year + Δ of every active measure + grid assumption.
 */
export function explainScenarioYear(out: ScenarioOutput, year: number, scopes: (1 | 2 | 3)[], method: Scope2Method = 'location'): ScenarioExplanation {
  const y = out.years.find((x) => x.year === year);
  if (!y) throw new RangeError(`year ${year} is not part of the scenario`);
  const total = scopeValue(y.totals, scopes, method);
  if (y.kind === 'actual') {
    return node({ id: `actual:${year}`, kind: 'actual', labelKey: 'scenario.actual_year', value: total, unit: 'kg CO2e', params: { year } });
  }
  const ref = out.years.find((x) => x.year === out.referenceYear)!;
  const children: ScenarioExplanation[] = [
    node({ id: `actual:${out.referenceYear}`, kind: 'actual', labelKey: 'scenario.reference_year', value: scopeValue(ref.totals, scopes, method), unit: 'kg CO2e', params: { year: out.referenceYear } }),
  ];
  for (const id of y.activeMeasureIds) {
    const m = out.measures.find((x) => x.measureId === id)!;
    const lines = m.lines.filter((l) => inScopes(l, scopes, method));
    if (lines.length === 0) continue;
    children.push(
      node({
        id: `measure:${id}`,
        kind: 'measure',
        labelKey: m.nameKey,
        value: lines.reduce((s, l) => s + l.co2eKg, 0),
        unit: 'kg CO2e',
        params: { startYear: m.startYear },
        children: lines.map((l, i) => node({ id: `measure:${id}/line:${i}`, kind: 'delta_line', labelKey: `ghg.${l.categoryCode}`, value: l.co2eKg, unit: 'kg CO2e', line: l })),
      }),
    );
  }
  for (const id of y.removedMeasureIds) {
    const m = out.measures.find((x) => x.measureId === id)!;
    const lines = m.lines.filter((l) => inScopes(l, scopes, method)).map((l) => ({ ...l, quantity: -l.quantity, co2eKg: -l.co2eKg }));
    if (lines.length === 0) continue;
    children.push(
      node({
        id: `without:${id}`,
        kind: 'measure',
        labelKey: m.nameKey,
        value: lines.reduce((s, l) => s + l.co2eKg, 0),
        unit: 'kg CO2e',
        params: { removed: 1 },
        children: lines.map((l, i) => node({ id: `without:${id}/line:${i}`, kind: 'delta_line', labelKey: `ghg.${l.categoryCode}`, value: l.co2eKg, unit: 'kg CO2e', line: l })),
      }),
    );
  }
  if (y.gridAssumptionKg !== 0 && scopes.includes(2) && method === 'location') {
    const ratio = gridRatioFor(out, year);
    children.push(
      node({
        id: `grid:${year}`,
        kind: 'grid_assumption',
        labelKey: 'scenario.grid_assumption',
        value: y.gridAssumptionKg,
        unit: 'kg CO2e',
        params: {
          referenceKgPerKwh: out.referenceGridKgPerKwh ?? 0,
          yearKgPerKwh: (out.referenceGridKgPerKwh ?? 0) * ratio,
          endKgPerKwh: out.settings.gridLocationKgPerKwhEnd ?? 0,
          endYear: out.endYear,
        },
      }),
    );
  }
  return node({ id: `scenario:${year}`, kind: 'scenario_total', labelKey: 'scenario.total', value: total, unit: 'kg CO2e', params: { year, method }, children });
}

/** Target value of one year on the linear path: base × (1 − pct × (year − base year) / (target year − base year)). */
export function explainTargetPoint(out: ScenarioOutput, targetId: number, year: number): ScenarioExplanation {
  const tg = out.targets.find((t) => t.targetId === targetId);
  if (!tg) throw new RangeError(`target ${targetId} unknown`);
  const p = tg.path.find((x) => x.year === year);
  if (!p) throw new RangeError(`year ${year} outside the target path`);
  return node({
    id: `target:${targetId}:${year}`,
    kind: 'target_point',
    labelKey: tg.nameKey,
    value: p.targetKg,
    unit: 'kg CO2e',
    params: { baseYear: tg.baseYear, targetYear: tg.targetYear, year, reductionPct: tg.reductionPct, baseKg: tg.baseKg, method: tg.scope2Method },
    children: [node({ id: `actual:${tg.baseYear}`, kind: 'actual', labelKey: 'scenario.base_year', value: tg.baseKg, unit: 'kg CO2e', params: { year: tg.baseYear } })],
  });
}

/** Measure calculator: CO2e per year, cost change, payback, abatement cost, funding value. */
export function explainMeasure(out: ScenarioOutput, measureId: number, method: Scope2Method = 'location'): ScenarioExplanation {
  const m = out.measures.find((x) => x.measureId === measureId);
  if (!m) throw new RangeError(`measure ${measureId} unknown`);
  const co2 = m.co2eKg.scope1 + (method === 'location' ? m.co2eKg.scope2Location : m.co2eKg.scope2Market) + m.co2eKg.scope3;
  const ratio = gridRatioFor(out, m.evaluationYear);
  const carbonPrice = out.years.find((y) => y.year === m.evaluationYear)?.costs?.carbonPriceEurPerT ?? 0;
  const children: ScenarioExplanation[] = [
    ...m.lines
      .filter((l) => l.scope !== 2 || l.scope2Method === method)
      .map((l, i) => node({ id: `measure:${measureId}/line:${i}`, kind: 'delta_line' as const, labelKey: `ghg.${l.categoryCode}`, value: l.co2eKg, unit: 'kg CO2e' as const, line: l })),
  ];
  if (ratio !== 1 && method === 'location') {
    const gridLines = m.lines.filter((l) => l.scope === 2 && l.scope2Method === 'location');
    const v = gridLines.reduce((s, l) => s + l.co2eKg * (ratio - 1), 0);
    if (v !== 0) children.push(node({ id: `measure:${measureId}/grid`, kind: 'grid_assumption', labelKey: 'scenario.grid_assumption', value: v, unit: 'kg CO2e', params: { ratio, year: m.evaluationYear } }));
  }
  const costs: ScenarioExplanation[] = [
    ...m.costLines.map((c, i) => node({ id: `measure:${measureId}/cost:${i}`, kind: 'cost_line' as const, labelKey: `cost.${c.costKind}`, value: c.amountEur, unit: 'EUR' as const, costLine: c })),
    node({ id: `measure:${measureId}/carbon`, kind: 'carbon_cost', labelKey: 'cost.carbon_market', value: m.carbonCostEur, unit: 'EUR', params: { priceEurPerT: carbonPrice, tonnes: carbonPrice ? m.carbonCostEur / carbonPrice : 0 } }),
    node({ id: `measure:${measureId}/opex`, kind: 'opex', labelKey: 'cost.opex', value: m.opexEur, unit: 'EUR' }),
  ];
  const result: ScenarioExplanation[] = [
    node({ id: `measure:${measureId}/co2e`, kind: 'measure_result', labelKey: 'scenario.co2e_per_year', value: co2, unit: 'kg CO2e', children }),
    node({ id: `measure:${measureId}/costs`, kind: 'measure_result', labelKey: 'scenario.cost_per_year', value: m.annualCostDeltaEur, unit: 'EUR', children: costs }),
  ];
  if (m.paybackYears !== null)
    result.push(node({ id: `measure:${measureId}/payback`, kind: 'payback', labelKey: 'scenario.payback', value: m.paybackYears, unit: 'years', params: { capexEur: m.capexEur, savingEur: -m.annualCostDeltaEur } }));
  if (m.abatementCostEurPerT !== null)
    result.push(
      node({
        id: `measure:${measureId}/abatement`,
        kind: 'abatement',
        labelKey: 'scenario.abatement_cost',
        value: m.abatementCostEurPerT,
        unit: 'EUR/t',
        params: { capexEur: m.capexEur, lifetimeYears: m.lifetimeYears, annualCostDeltaEur: m.annualCostDeltaEur, reductionT: -co2 / 1000 },
      }),
    );
  if (m.fundingCo2SavingKg !== null)
    result.push(node({ id: `measure:${measureId}/funding`, kind: 'funding', labelKey: 'scenario.funding_saving', value: -m.fundingCo2SavingKg, unit: 'kg CO2e', params: { note: 'bafa_only' } }));
  return node({ id: `measure:${measureId}`, kind: 'measure', labelKey: m.nameKey, value: co2, unit: 'kg CO2e', params: { startYear: m.startYear, evaluationYear: m.evaluationYear }, children: result });
}

// ---------------------------------------------------------------------------
// Text rendering (German / English)
// ---------------------------------------------------------------------------

const T = {
  de: {
    year: 'Jahr',
    reference: 'Ist-Wert aus dem Rechenkern, Herleitung dort',
    measureFrom: 'wirkt ab',
    delta: 'Änderung',
    factor: 'Faktor',
    source: 'Quelle',
    grid: 'Annahme Strommix: standortbasierter Faktor linear von',
    to: 'auf',
    in: 'in',
    target: 'Zielwert',
    payback: 'Amortisation: Investition / jährliche Einsparung',
    abatement: 'CO2-Vermeidungskosten: (Investition / Nutzungsdauer + Kostenänderung pro Jahr) / Einsparung',
    funding: 'Förderrelevante CO2-Einsparung nach BAFA (EEW), nur für den Förderantrag, nicht Teil der Bilanz',
    carbon: 'CO2-Preis (BEHG / ETS 2)',
    opex: 'laufende Kosten ohne Energie',
    years: 'Jahre',
    sumOf: 'Summe aus',
    without: 'Ohne',
    marketFactor: 'marktbasierter Faktor mit minus ohne Maßnahme',
  },
  en: {
    year: 'Year',
    reference: 'actual value from the calculation core, derivation there',
    measureFrom: 'effective from',
    delta: 'Change',
    factor: 'Factor',
    source: 'Source',
    grid: 'Grid mix assumption: location-based factor linear from',
    to: 'to',
    in: 'in',
    target: 'Target value',
    payback: 'Payback: investment / annual saving',
    abatement: 'Abatement cost: (investment / lifetime + annual cost change) / reduction',
    funding: 'Funding-relevant CO2 saving per BAFA (EEW), only for the funding application, not part of the inventory',
    carbon: 'carbon price (BEHG / ETS 2)',
    opex: 'running costs without energy',
    years: 'years',
    sumOf: 'Sum of',
    without: 'Without',
    marketFactor: 'market-based factor with minus without the measure',
  },
} as const;

function fmt(e: Pick<ScenarioExplanation, 'value' | 'unit'>, lang: Lang): string {
  if (e.unit === 'EUR') return `${formatNumber(e.value, lang, 0)} €`;
  if (e.unit === 'EUR/t') return `${formatNumber(e.value, lang, 0)} €/t CO2e`;
  if (e.unit === 'years') return `${formatNumber(e.value, lang, 1)} ${T[lang].years}`;
  return `${formatNumber(e.value / 1000, lang, 1)} t CO2e`;
}

/** Renders one node (not the whole subtree) as text lines. */
export function renderScenarioExplanation(e: ScenarioExplanation, lang: Lang, label: (key: string) => string = (k) => k): string[] {
  const t = T[lang];
  const n = (v: number, d = 2) => formatNumber(v, lang, d);
  const p = e.params;
  const out: string[] = [];
  switch (e.kind) {
    case 'delta_line': {
      const l = e.line!;
      out.push(`${t.delta}: ${n(l.quantity, 0)} ${l.unit} × ${n(l.co2ePerUnit, 4)} kg CO2e/${l.unit} = ${fmt(e, lang)}`);
      const pv = l.provenance;
      if (l.factorKey === 'market_factor') out.push(`  ${t.factor}: ${t.marketFactor}`);
      if (pv) out.push(`  ${t.factor}: ${pv.publisher ?? ''} ${pv.version ?? ''}${pv.validYear ? ` (${pv.validYear})` : ''}${pv.kind === 'adjusted' ? ` – ${pv.adjustment?.reason ?? ''}` : ''}`.trimEnd());
      if (l.noteKey) out.push(`  ${label(l.noteKey)}`);
      return out;
    }
    case 'cost_line': {
      const c = e.costLine!;
      out.push(`${label(e.labelKey)}: ${n(c.quantity, 0)} ${c.unit} × ${n(c.unitPriceEur, 4)} €/${c.unit} = ${fmt(e, lang)}`);
      return out;
    }
    case 'carbon_cost':
      out.push(`${t.carbon}: ${n(Number(p.tonnes), 1)} t × ${n(Number(p.priceEurPerT), 0)} €/t = ${fmt(e, lang)}`);
      return out;
    case 'opex':
      out.push(`${t.opex}: ${fmt(e, lang)}`);
      return out;
    case 'grid_assumption':
      if (p.referenceKgPerKwh !== undefined)
        out.push(`${t.grid} ${n(Number(p.referenceKgPerKwh), 3)} ${t.to} ${n(Number(p.endKgPerKwh), 3)} kg/kWh ${t.in} ${p.endYear}: ${fmt(e, lang)}`);
      else out.push(`${label(e.labelKey)} (× ${n(Number(p.ratio), 3)}): ${fmt(e, lang)}`);
      return out;
    case 'target_point':
      out.push(`${t.target} ${p.year}: ${n(Number(p.baseKg) / 1000, 1)} t × (1 − ${n(Number(p.reductionPct), 1)} % × (${p.year} − ${p.baseYear}) / (${p.targetYear} − ${p.baseYear})) = ${fmt(e, lang)}`);
      return out;
    case 'payback':
      out.push(`${t.payback}: ${n(Number(p.capexEur), 0)} € / ${n(Number(p.savingEur), 0)} € = ${fmt(e, lang)}`);
      return out;
    case 'abatement':
      out.push(
        `${t.abatement}: (${n(Number(p.capexEur), 0)} € / ${p.lifetimeYears} + ${n(Number(p.annualCostDeltaEur), 0)} €) / ${n(Number(p.reductionT), 1)} t = ${fmt(e, lang)}`,
      );
      return out;
    case 'funding':
      out.push(`${t.funding}: ${fmt(e, lang)}`);
      return out;
    case 'actual':
      out.push(`${label(e.labelKey)} ${p.year}: ${fmt(e, lang)} (${t.reference})`);
      return out;
    default:
      out.push(`${p.removed ? `${t.without}: ` : ''}${label(e.labelKey)}${p.startYear ? ` (${t.measureFrom} ${p.startYear})` : ''}: ${fmt(e, lang)}`);
      if (e.children.length > 0) {
        out.push(`${t.sumOf}:`);
        for (const c of e.children) out.push(`  ${label(c.labelKey)}: ${fmt(c, lang)}`);
      }
      return out;
  }
}
