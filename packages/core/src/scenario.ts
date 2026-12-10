// Scenarios, target path and measure calculator (AP18).
//
// Idea: the future is never "guessed" by a model. A scenario year is
//   actual reference year (result of calculateYear)
//   + the change of every active measure (Δ quantity × factor of the reference year)
//   + optional, clearly marked assumptions (grid mix, carbon price).
// Every number keeps its derivation, so the info button works like in the core.
// Deterministic: same input, same output. No database, no UI.

import type {
  CalculationInput,
  CalculationOutput,
  EmissionBucket,
  EmissionFactor,
  FactorProvenance,
  PriceKind,
  Scope2Method,
} from './model.ts';
import { UnitTable } from './units.ts';
import { localMidnightUtcMs } from './time.ts';

// ---------------------------------------------------------------------------
// Input
// ---------------------------------------------------------------------------

/** How a measure changes one data stream, per full year of effect. */
export type MeasureChange =
  /** Percent of the stream's reference-year quantity, e.g. -60. */
  | { kind: 'relative'; pct: number }
  /** Fixed quantity per year in `unitCode` (converted to the stream unit), e.g. -180000 kWh. */
  | { kind: 'absolute'; quantity: number; unitCode: string }
  /** Raise the share of one supplier to `share` (0..1); the quantity moves away from the other suppliers. */
  | { kind: 'supplier_share'; supplierRef: string; share: number }
  /** Market-based factor of the grid electricity with and without the measure (e.g. green power contract). */
  | { kind: 'market_factor'; withKgPerKwh: number; withoutKgPerKwh: number };

export interface MeasureEffect {
  /** Data stream code, e.g. 'gas_furnace' or 'el_grid_import'. */
  streamCode: string;
  change: MeasureChange;
  /** Source the change belongs to (drilldown, 3D highlight); default: the stream's own source. */
  sourceCode?: string | null;
  /** Translation key of the assumption behind the number, shown in the derivation. */
  noteKey?: string | null;
}

export interface Measure {
  id: number;
  nameKey: string;
  /** Source the measure belongs to (3D highlight). */
  sourceCode: string | null;
  startYear: number;
  capexEur: number;
  /** Running costs per year WITHOUT energy and CO2 costs (those follow from the effects); negative = saving. */
  opexEurPerYear: number;
  lifetimeYears: number;
  /**
   * Implemented measures are already contained in the actual figures. Their effects
   * describe what they changed; switching one off ("what if we had not done it?")
   * removes that change from the projected years.
   */
  implemented: boolean;
  effects: MeasureEffect[];
}

export interface Target {
  id: number;
  nameKey: string;
  scopes: (1 | 2 | 3)[];
  baseYear: number;
  targetYear: number;
  reductionPct: number;
  /** Scope 2 method used to measure target achievement (decision 2026-12-10: location). */
  scope2Method: Scope2Method;
}

/** CO2e totals of one calculated year, kg. */
export interface YearTotals {
  year: number;
  scope1: number;
  scope2Location: number;
  scope2Market: number;
  scope3: number;
}

export interface ScenarioSettings {
  /** Measures that are switched on. A planned measure adds its change, an implemented one that is off removes it. */
  enabledMeasureIds: number[];
  /** Market carbon price on fuels from the year after the reference year (€/t); null = price table. */
  carbonPriceEurPerT: number | null;
  /** Assumed location-based grid factor in the end year (kg CO2e/kWh), linear from the reference; null = constant. */
  gridLocationKgPerKwhEnd: number | null;
  /** Internal (shadow) carbon price; null = configuration of the reference run. */
  internalCarbonPriceEurPerT: number | null;
}

/** Conversion of a stream quantity to the energy basis of a funding factor (e.g. kWh Hs -> kWh Hi). */
export interface FundingConversion {
  activityType: string;
  fromUnit: string;
  /** Multiply the stream quantity with this to get kWh (net calorific value). */
  kwhHiPerUnit: number;
  sourceRef: string;
}

export interface ScenarioInput {
  reference: { input: CalculationInput; output: CalculationOutput };
  /** Totals of all calculated years (at least the base years of the targets and the reference year). */
  actuals: YearTotals[];
  targets: Target[];
  measures: Measure[];
  endYear: number;
  settings: ScenarioSettings;
  /** BAFA factors (purpose = funding), only for the measure calculator, never in the balance. */
  fundingFactors: EmissionFactor[];
  fundingConversions: FundingConversion[];
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export type ScenarioIssueCode =
  | 'stream_unknown'
  | 'unit_mismatch'
  | 'no_reference_quantity'
  | 'supplier_share_not_raised'
  | 'funding_conversion_missing'
  | 'measure_starts_before_projection'
  | 'capacity_price_not_projected';

export interface ScenarioIssue {
  code: ScenarioIssueCode;
  measureId: number | null;
  params: Record<string, string | number>;
}

/** One line of a measure's effect: Δ quantity × reference factor. */
export interface DeltaLine {
  measureId: number;
  streamCode: string;
  sourceId: number;
  supplierRef: string | null;
  categoryCode: string;
  scope: 1 | 2 | 3;
  scope2Method: Scope2Method | null;
  quantity: number; // Δ in stream unit
  unit: string;
  /** kg CO2e per stream unit in the reference year (before grid assumption). */
  co2ePerUnit: number;
  co2eKg: number; // Δ before grid assumption
  factorKey: string;
  provenance: FactorProvenance | null;
  noteKey: string | null;
}

export interface CostDeltaLine {
  measureId: number;
  streamCode: string;
  costKind: PriceKind;
  quantity: number;
  unit: string;
  unitPriceEur: number;
  amountEur: number;
}

export interface MeasureResult {
  measureId: number;
  nameKey: string;
  implemented: boolean;
  enabled: boolean;
  startYear: number;
  capexEur: number;
  lifetimeYears: number;
  /** Year used for prices and grid assumption of the annual figures. */
  evaluationYear: number;
  /** Δ per full year, kg CO2e (negative = reduction). */
  co2eKg: { scope1: number; scope2Location: number; scope2Market: number; scope3: number };
  energyCostEur: number; // Δ energy costs per year
  carbonCostEur: number; // Δ market CO2 costs per year (BEHG / ETS 2)
  opexEur: number;
  /** energy + carbon + opex; negative = saving. */
  annualCostDeltaEur: number;
  shadowCostEur: number; // Δ internal carbon price (not an expense)
  /** capex / yearly saving; null if the measure saves no money. */
  paybackYears: number | null;
  /** Same with the internal carbon price added to the saving. */
  paybackWithShadowYears: number | null;
  /** (capex / lifetime + annual cost Δ) / reduction in t; null if no reduction. */
  abatementCostEurPerT: number | null;
  /** Funding-relevant CO2 saving per year (BAFA EEW), kg CO2; null if a conversion is missing. */
  fundingCo2SavingKg: number | null;
  lines: DeltaLine[];
  costLines: CostDeltaLine[];
}

export interface ScenarioYear {
  year: number;
  kind: 'actual' | 'projected';
  totals: YearTotals;
  /** Δ of the grid assumption contained in totals.scope2Location (kg). */
  gridAssumptionKg: number;
  activeMeasureIds: number[];
  /** Implemented measures switched off: their change is taken out ("what if we had not done it?"). */
  removedMeasureIds: number[];
  /** Real costs; only for projected years and the reference year. */
  costs: { energyEur: number; carbonEur: number; opexEur: number; capexEur: number; shadowEur: number; carbonPriceEurPerT: number } | null;
}

export interface TargetPathPoint {
  year: number;
  targetKg: number;
  valueKg: number | null;
  kind: 'actual' | 'projected' | null;
}

export interface TargetResult {
  targetId: number;
  nameKey: string;
  scopes: (1 | 2 | 3)[];
  scope2Method: Scope2Method;
  baseYear: number;
  targetYear: number;
  reductionPct: number;
  baseKg: number;
  targetKg: number;
  path: TargetPathPoint[];
  /** Value in the target year (projected), kg. */
  valueAtTargetYearKg: number | null;
  /** valueAtTargetYear − target; > 0 means the target is missed. */
  gapKg: number | null;
  reductionAchievedPct: number | null;
  reached: boolean | null;
}

export interface ScenarioOutput {
  referenceYear: number;
  endYear: number;
  settings: ScenarioSettings;
  referenceGridKgPerKwh: number | null;
  years: ScenarioYear[];
  measures: MeasureResult[];
  targets: TargetResult[];
  issues: ScenarioIssue[];
}

// ---------------------------------------------------------------------------
// Reference profile: intensities and prices per stream from the reference run
// ---------------------------------------------------------------------------

interface Group {
  categoryCode: string;
  scope: 1 | 2 | 3;
  scope2Method: Scope2Method | null;
  factorKey: string;
  quantity: number;
  co2eKg: number;
}

const COMBUSTION_CATEGORIES = new Set(['s1_stationary', 's1_mobile']);
const QUANTITY_COST_KINDS: PriceKind[] = ['energy_work', 'grid_fee', 'fuel', 'feed_in', 'charging_revenue'];
/** Energy bill of the reference year; Scope 3 purchases (material, freight, ...) stay out of the scenario costs. */
const ENERGY_COST_KINDS = new Set<PriceKind>([...QUANTITY_COST_KINDS, 'energy_capacity']);

class Reference {
  readonly year: number;
  readonly units: UnitTable;
  private readonly streamByCode: Map<string, CalculationInput['streams'][number]>;
  private readonly firstGas: Map<string, string>;
  readonly sourceIdByCode: Map<string, number>;

  readonly input: CalculationInput;
  readonly output: CalculationOutput;

  constructor(input: CalculationInput, output: CalculationOutput) {
    this.input = input;
    this.output = output;
    this.year = output.reportingYear;
    this.units = new UnitTable(input.units);
    this.streamByCode = new Map(input.streams.map((s) => [s.code, s]));
    this.firstGas = new Map(output.factors.map((f) => [f.key, f.gases[0]?.key ?? '']));
    this.sourceIdByCode = new Map(input.sources.map((s) => [s.code, s.id]));
  }

  stream(code: string) {
    return this.streamByCode.get(code) ?? null;
  }

  /** Emission buckets that belong to a stream: its own, or its share if it is a sub-meter. */
  private buckets(streamId: number): EmissionBucket[] {
    // metered stream itself (incl. shares given to sub-meters and remainder), or a sub-meter's share
    return this.output.emissions.filter((b) => b.streamId === streamId || b.allocationStreamId === streamId);
  }

  /** Groups per category × method × factor with quantity (stream unit) and CO2e. */
  groups(streamId: number): Group[] {
    const map = new Map<string, Group>();
    for (const b of this.buckets(streamId)) {
      const k = `${b.categoryCode}|${b.scope2Method ?? ''}|${b.factorKey}`;
      let g = map.get(k);
      if (!g) {
        g = { categoryCode: b.categoryCode, scope: b.scope, scope2Method: b.scope2Method, factorKey: b.factorKey, quantity: 0, co2eKg: 0 };
        map.set(k, g);
      }
      if (b.gasKey === this.firstGas.get(b.factorKey)) g.quantity += b.quantity;
      g.co2eKg += b.co2eKg;
    }
    return [...map.values()].sort((a, b) => (a.categoryCode + a.factorKey).localeCompare(b.categoryCode + b.factorKey));
  }

  /** Reference-year quantity of a stream in its own unit. */
  quantity(streamId: number): number {
    const own = this.groups(streamId).filter((g) => g.scope !== 3 || g.categoryCode !== 's3_c03');
    const basis = own.length > 0 ? own : this.groups(streamId);
    const perCat = new Map<string, number>();
    for (const g of basis) perCat.set(`${g.categoryCode}|${g.scope2Method ?? ''}`, (perCat.get(`${g.categoryCode}|${g.scope2Method ?? ''}`) ?? 0) + g.quantity);
    if (perCat.size > 0) return Math.max(...perCat.values());
    return this.rawQuantity(streamId, null);
  }

  /** Sum of current raw records inside the reference year (optionally one supplier). */
  rawQuantity(streamId: number, supplierRef: string | null | undefined): number {
    const tz = this.input.config.timeZone;
    const from = localMidnightUtcMs(this.year, 1, 1, tz);
    const to = localMidnightUtcMs(this.year + 1, 1, 1, tz);
    let sum = 0;
    for (const r of this.input.records) {
      if (r.streamId !== streamId) continue;
      if (supplierRef !== undefined && r.supplierRef !== supplierRef) continue;
      const s = Date.parse(r.periodStart);
      const e = Date.parse(r.periodEnd);
      const overlap = Math.min(e, to) - Math.max(s, from);
      if (overlap <= 0 || e <= s) continue;
      sum += r.quantity * (overlap / (e - s));
    }
    return sum;
  }

  /** Factor keys that belong to an adjustment for this supplier. */
  supplierFactorKeys(supplierRef: string): Set<string> {
    const adjIds = new Set(this.input.adjustments.filter((a) => a.supplierRef === supplierRef).map((a) => a.id));
    return new Set(this.output.factors.filter((f) => f.provenance.adjustment && adjIds.has(f.provenance.adjustment.id)).map((f) => f.key));
  }

  provenance(factorKey: string): FactorProvenance | null {
    return this.output.factors.find((f) => f.key === factorKey)?.provenance ?? null;
  }

  /** Unit prices (€/stream unit) of the quantity-based cost kinds, from the stream or its billing parent. */
  unitPrices(streamId: number): { kind: PriceKind; unitPriceEur: number; unit: string }[] {
    let id: number | null = streamId;
    const seen = new Set<number>();
    while (id !== null && !seen.has(id)) {
      seen.add(id);
      const list = this.output.costs.filter((c) => c.streamId === id && !c.isShadow && QUANTITY_COST_KINDS.includes(c.costKind));
      if (list.length > 0) {
        const byKind = new Map<PriceKind, { amount: number; basis: number; unit: string }>();
        for (const c of list) {
          const e = byKind.get(c.costKind) ?? { amount: 0, basis: 0, unit: c.basisUnit };
          e.amount += c.amountEur;
          e.basis += c.basisQuantity;
          byKind.set(c.costKind, e);
        }
        return [...byKind.entries()].filter(([, e]) => e.basis !== 0).map(([kind, e]) => ({ kind, unitPriceEur: e.amount / e.basis, unit: e.unit }));
      }
      const s = this.input.streams.find((x) => x.id === id);
      id = s?.partOfStreamId ?? null;
      // electricity sub-meters hang on the derived consumption stream; their bill is the grid import
      if (id === null && s && s.activityType === 'electricity_consumption') {
        const grid = this.input.streams.find((x) => x.activityType === 'electricity_grid' && x.sourceId === s.sourceId);
        id = grid?.id ?? null;
      }
    }
    return [];
  }

  /** Real costs of the reference year split into energy (everything except carbon) and carbon (BEHG/ETS 2). */
  costTotals() {
    let energy = 0;
    let carbon = 0;
    let carbonT = 0;
    for (const c of this.output.costs) {
      if (c.isShadow) continue;
      if (c.costKind === 'carbon_behg' || c.costKind === 'carbon_ets2') {
        carbon += c.amountEur;
        carbonT += c.basisQuantity;
      } else if (ENERGY_COST_KINDS.has(c.costKind)) energy += c.amountEur;
    }
    return { energy, carbon, carbonT };
  }

  /** Average location-based grid factor of the reference year (kg CO2e/kWh). */
  gridLocationKgPerKwh(): number | null {
    let q = 0;
    let kg = 0;
    for (const s of this.input.streams.filter((x) => x.activityType === 'electricity_grid')) {
      for (const g of this.groups(s.id)) {
        if (g.scope !== 2 || g.scope2Method !== 'location') continue;
        q += g.quantity;
        kg += g.co2eKg;
      }
    }
    return q > 0 ? kg / q : null;
  }

  isGridLocation(categoryScope: number, method: Scope2Method | null, streamCode: string) {
    return categoryScope === 2 && method === 'location' && this.stream(streamCode)?.activityType === 'electricity_grid';
  }

  /** Carbon price for a projected year from the price table: ETS 2 (scenario) if valid, else the last BEHG price. */
  defaultCarbonPrice(year: number): number {
    const ms = localMidnightUtcMs(year, 1, 1, this.input.config.timeZone);
    const valid = (kind: PriceKind, scenario: boolean) =>
      this.input.prices
        .filter((p) => p.kind === kind && p.isScenario === scenario && Date.parse(p.validFrom) <= ms && (p.validTo === null || Date.parse(p.validTo) > ms))
        .sort((a, b) => Date.parse(b.validFrom) - Date.parse(a.validFrom))[0];
    const ets2 = valid('carbon_ets2', true);
    if (ets2) return ets2.valueEur;
    const behg = this.input.prices.filter((p) => p.kind === 'carbon_behg' && !p.isScenario).sort((a, b) => Date.parse(b.validFrom) - Date.parse(a.validFrom))[0];
    return behg?.valueEur ?? 0;
  }
}

// ---------------------------------------------------------------------------
// Measure effects -> delta lines
// ---------------------------------------------------------------------------

function deltaLines(ref: Reference, m: Measure, issues: ScenarioIssue[]): { lines: DeltaLine[]; costLines: CostDeltaLine[]; quantities: { streamCode: string; activityType: string; quantity: number; unit: string }[] } {
  const lines: DeltaLine[] = [];
  const costLines: CostDeltaLine[] = [];
  const quantities: { streamCode: string; activityType: string; quantity: number; unit: string }[] = [];
  for (const eff of m.effects) {
    const stream = ref.stream(eff.streamCode);
    if (!stream) {
      issues.push({ code: 'stream_unknown', measureId: m.id, params: { stream: eff.streamCode } });
      continue;
    }
    const sourceId = (eff.sourceCode && ref.sourceIdByCode.get(eff.sourceCode)) || stream.sourceId;
    const groups = ref.groups(stream.id);
    const note = eff.noteKey ?? null;

    // parts: (Δ quantity, groups to apply, supplier)
    const parts: { qty: number; groups: Group[]; supplierRef: string | null }[] = [];
    const c = eff.change;
    if (c.kind === 'relative' || c.kind === 'absolute') {
      let qty: number;
      if (c.kind === 'relative') {
        const base = ref.quantity(stream.id);
        if (base === 0) issues.push({ code: 'no_reference_quantity', measureId: m.id, params: { stream: stream.code } });
        qty = (base * c.pct) / 100;
      } else {
        const f = ref.units.factor(c.unitCode, stream.unitCode);
        if (f === null) {
          issues.push({ code: 'unit_mismatch', measureId: m.id, params: { stream: stream.code, unit: c.unitCode, streamUnit: stream.unitCode } });
          continue;
        }
        qty = c.quantity * f;
      }
      parts.push({ qty, groups: averageGroups(groups), supplierRef: null });
    } else if (c.kind === 'market_factor') {
      const qty = ref.quantity(stream.id);
      const g = groups.find((x) => x.scope === 2 && x.scope2Method === 'market');
      const perUnit = c.withKgPerKwh - c.withoutKgPerKwh;
      lines.push({
        measureId: m.id,
        streamCode: stream.code,
        sourceId,
        supplierRef: null,
        categoryCode: g?.categoryCode ?? 's2_electricity',
        scope: 2,
        scope2Method: 'market',
        quantity: qty,
        unit: stream.unitCode,
        co2ePerUnit: perUnit,
        co2eKg: qty * perUnit,
        factorKey: 'market_factor',
        provenance: null,
        noteKey: note,
      });
      continue;
    } else {
      const total = ref.rawQuantity(stream.id, undefined);
      const current = ref.rawQuantity(stream.id, c.supplierRef);
      const move = c.share * total - current;
      if (move <= 0) {
        issues.push({ code: 'supplier_share_not_raised', measureId: m.id, params: { stream: stream.code, supplier: c.supplierRef, share: c.share } });
        continue;
      }
      const supKeys = ref.supplierFactorKeys(c.supplierRef);
      parts.push({ qty: move, groups: averageGroups(groups.filter((g) => supKeys.has(g.factorKey))), supplierRef: c.supplierRef });
      parts.push({ qty: -move, groups: averageGroups(groups.filter((g) => !supKeys.has(g.factorKey))), supplierRef: null });
    }

    for (const p of parts) {
      quantities.push({ streamCode: stream.code, activityType: stream.activityType, quantity: p.qty, unit: stream.unitCode });
      for (const g of p.groups) {
        const perUnit = g.quantity !== 0 ? g.co2eKg / g.quantity : 0;
        lines.push({
          measureId: m.id,
          streamCode: stream.code,
          sourceId,
          supplierRef: p.supplierRef,
          categoryCode: g.categoryCode,
          scope: g.scope,
          scope2Method: g.scope2Method,
          quantity: p.qty,
          unit: stream.unitCode,
          co2ePerUnit: perUnit,
          co2eKg: p.qty * perUnit,
          factorKey: g.factorKey,
          provenance: ref.provenance(g.factorKey),
          noteKey: note,
        });
      }
      // supplier shifts change material prices, which are part of the measure's opex
      if (c.kind === 'supplier_share') continue;
      for (const up of ref.unitPrices(stream.id)) {
        costLines.push({ measureId: m.id, streamCode: stream.code, costKind: up.kind, quantity: p.qty, unit: stream.unitCode, unitPriceEur: up.unitPriceEur, amountEur: p.qty * up.unitPriceEur });
      }
    }
  }
  return { lines, costLines, quantities };
}

/**
 * Merges groups of one category × method into one average intensity
 * (e.g. market-based: contract part and fallback part of the grid import).
 * Factor key and quantity of the largest group are kept for the derivation.
 */
function averageGroups(groups: Group[]): Group[] {
  const map = new Map<string, Group & { maxQ: number }>();
  for (const g of groups) {
    const k = `${g.categoryCode}|${g.scope2Method ?? ''}`;
    const e = map.get(k);
    if (!e) {
      map.set(k, { ...g, maxQ: g.quantity });
      continue;
    }
    e.quantity += g.quantity;
    e.co2eKg += g.co2eKg;
    if (g.quantity > e.maxQ) {
      e.maxQ = g.quantity;
      e.factorKey = g.factorKey;
    }
  }
  return [...map.values()].map(({ maxQ: _m, ...g }) => g);
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

export function calculateScenario(si: ScenarioInput): ScenarioOutput {
  const ref = new Reference(si.reference.input, si.reference.output);
  const refYear = ref.year;
  const issues: ScenarioIssue[] = [];
  const settings = si.settings;
  const enabled = new Set(settings.enabledMeasureIds);
  const internalPrice = settings.internalCarbonPriceEurPerT ?? si.reference.input.config.internalCarbonPriceEurPerT;
  const targetMethod = si.reference.input.config.scope2TotalMethod;
  const refGrid = ref.gridLocationKgPerKwh();

  const gridRatio = (year: number) => gridRatioFor({ referenceYear: refYear, endYear: si.endYear, settings, referenceGridKgPerKwh: refGrid }, year);
  const carbonPrice = (year: number) => (year > refYear && settings.carbonPriceEurPerT !== null ? settings.carbonPriceEurPerT : ref.defaultCarbonPrice(year));

  // reference baseline per scope, split into grid-location part (scaled by assumption) and the rest
  const refTotals = { scope1: 0, scope2Location: 0, scope2Market: 0, scope3: 0 };
  let refGridLocationKg = 0;
  for (const b of si.reference.output.emissions) {
    if (b.scope === 1) refTotals.scope1 += b.co2eKg;
    else if (b.scope === 3) refTotals.scope3 += b.co2eKg;
    else if (b.scope2Method === 'location') {
      refTotals.scope2Location += b.co2eKg;
      const st = si.reference.input.streams.find((s) => s.id === b.streamId);
      if (st?.activityType === 'electricity_grid') refGridLocationKg += b.co2eKg;
    } else refTotals.scope2Market += b.co2eKg;
  }
  const refCosts = ref.costTotals();
  if (si.reference.output.costs.some((c) => c.costKind === 'energy_capacity'))
    issues.push({ code: 'capacity_price_not_projected', measureId: null, params: {} });

  // measures
  const measureResults: MeasureResult[] = [];
  const linesById = new Map<number, ReturnType<typeof deltaLines>>();
  for (const m of [...si.measures].sort((a, b) => a.startYear - b.startYear || a.id - b.id)) {
    if (!m.implemented && m.startYear <= refYear) issues.push({ code: 'measure_starts_before_projection', measureId: m.id, params: { startYear: m.startYear, referenceYear: refYear } });
    const d = deltaLines(ref, m, issues);
    linesById.set(m.id, d);
    const evalYear = Math.max(m.startYear, refYear + 1);
    measureResults.push(evaluateMeasure(m, enabled.has(m.id), evalYear, d, ref, gridRatio(evalYear), carbonPrice(evalYear), internalPrice, targetMethod, si, issues));
  }

  // years
  const years: ScenarioYear[] = [];
  for (const a of [...si.actuals].sort((x, y) => x.year - y.year)) {
    if (a.year > refYear) continue;
    years.push({
      year: a.year,
      kind: 'actual',
      totals: a,
      gridAssumptionKg: 0,
      activeMeasureIds: [],
      removedMeasureIds: [],
      costs:
        a.year === refYear
          ? {
              energyEur: refCosts.energy,
              carbonEur: refCosts.carbon,
              opexEur: 0,
              capexEur: 0,
              shadowEur: (refTotals.scope1 + (targetMethod === 'location' ? refTotals.scope2Location : refTotals.scope2Market) + refTotals.scope3) / 1000 * internalPrice,
              carbonPriceEurPerT: refCosts.carbonT > 0 ? refCosts.carbon / refCosts.carbonT : ref.defaultCarbonPrice(refYear),
            }
          : null,
    });
  }
  for (let y = refYear + 1; y <= si.endYear; y++) {
    const ratio = gridRatio(y);
    const active = si.measures.filter((m) => !m.implemented && enabled.has(m.id) && m.startYear <= y).map((m) => m.id).sort((a, b) => a - b);
    const removed = si.measures.filter((m) => m.implemented && !enabled.has(m.id)).map((m) => m.id).sort((a, b) => a - b);
    const t = { year: y, scope1: refTotals.scope1, scope2Location: refTotals.scope2Location, scope2Market: refTotals.scope2Market, scope3: refTotals.scope3 };
    let gridKg = refGridLocationKg * (ratio - 1);
    let energy = refCosts.energy;
    let carbonT = refCosts.carbonT;
    let opex = 0;
    let capex = 0;
    for (const id of [...active, ...removed]) {
      const d = linesById.get(id);
      const m = si.measures.find((x) => x.id === id)!;
      const sign = m.implemented ? -1 : 1; // an implemented measure that is off: take its change out
      opex += sign * m.opexEurPerYear;
      if (!m.implemented && m.startYear === y) capex += m.capexEur;
      if (!d) continue;
      for (const l of d.lines) {
        const kg = sign * l.co2eKg;
        if (l.scope === 1) t.scope1 += kg;
        else if (l.scope === 3) t.scope3 += kg;
        else if (l.scope2Method === 'location') {
          t.scope2Location += kg;
          if (ref.isGridLocation(l.scope, l.scope2Method, l.streamCode)) gridKg += kg * (ratio - 1);
        } else t.scope2Market += kg;
        if (COMBUSTION_CATEGORIES.has(l.categoryCode)) carbonT += kg / 1000;
      }
      for (const c of d.costLines) energy += sign * c.amountEur;
    }
    t.scope2Location += gridKg;
    const shadow = ((t.scope1 + (targetMethod === 'location' ? t.scope2Location : t.scope2Market) + t.scope3) / 1000) * internalPrice;
    years.push({
      year: y,
      kind: 'projected',
      totals: t,
      gridAssumptionKg: gridKg,
      activeMeasureIds: active,
      removedMeasureIds: removed,
      costs: { energyEur: energy, carbonEur: carbonT * carbonPrice(y), opexEur: opex, capexEur: capex, shadowEur: shadow, carbonPriceEurPerT: carbonPrice(y) },
    });
  }

  const targets = si.targets.map((tg) => targetResult(tg, si.actuals, years));
  return { referenceYear: refYear, endYear: si.endYear, settings, referenceGridKgPerKwh: refGrid, years, measures: measureResults, targets, issues };
}

/** Factor on location-based grid emissions in a year from the grid assumption (1 = unchanged). */
export function gridRatioFor(o: Pick<ScenarioOutput, 'referenceYear' | 'endYear' | 'settings' | 'referenceGridKgPerKwh'>, year: number): number {
  const end = o.settings.gridLocationKgPerKwhEnd;
  const refGrid = o.referenceGridKgPerKwh;
  if (end === null || refGrid === null || refGrid === 0 || year <= o.referenceYear) return 1;
  const t = Math.min(1, (year - o.referenceYear) / Math.max(1, o.endYear - o.referenceYear));
  return (refGrid + (end - refGrid) * t) / refGrid;
}

/** Sum of the scopes of a target (Scope 2 with the given method), kg. */
export function scopeValue(t: YearTotals, scopes: (1 | 2 | 3)[], method: Scope2Method): number {
  let v = 0;
  if (scopes.includes(1)) v += t.scope1;
  if (scopes.includes(2)) v += method === 'location' ? t.scope2Location : t.scope2Market;
  if (scopes.includes(3)) v += t.scope3;
  return v;
}

function emptyResult(m: Measure, enabled: boolean): MeasureResult {
  return {
    measureId: m.id,
    nameKey: m.nameKey,
    implemented: m.implemented,
    enabled,
    startYear: m.startYear,
    capexEur: m.capexEur,
    lifetimeYears: m.lifetimeYears,
    evaluationYear: m.startYear,
    co2eKg: { scope1: 0, scope2Location: 0, scope2Market: 0, scope3: 0 },
    energyCostEur: 0,
    carbonCostEur: 0,
    opexEur: m.opexEurPerYear,
    annualCostDeltaEur: m.opexEurPerYear,
    shadowCostEur: 0,
    paybackYears: null,
    paybackWithShadowYears: null,
    abatementCostEurPerT: null,
    fundingCo2SavingKg: null,
    lines: [],
    costLines: [],
  };
}

function evaluateMeasure(
  m: Measure,
  enabled: boolean,
  evalYear: number,
  d: ReturnType<typeof deltaLines>,
  ref: Reference,
  gridRatio: number,
  carbonPrice: number,
  internalPrice: number,
  targetMethod: Scope2Method,
  si: ScenarioInput,
  issues: ScenarioIssue[],
): MeasureResult {
  const r = emptyResult(m, enabled);
  r.evaluationYear = evalYear;
  r.lines = d.lines;
  r.costLines = d.costLines;
  let carbonT = 0;
  for (const l of d.lines) {
    const kg = ref.isGridLocation(l.scope, l.scope2Method, l.streamCode) ? l.co2eKg * gridRatio : l.co2eKg;
    if (l.scope === 1) r.co2eKg.scope1 += kg;
    else if (l.scope === 3) r.co2eKg.scope3 += kg;
    else if (l.scope2Method === 'location') r.co2eKg.scope2Location += kg;
    else r.co2eKg.scope2Market += kg;
    if (COMBUSTION_CATEGORIES.has(l.categoryCode)) carbonT += l.co2eKg / 1000;
  }
  r.energyCostEur = d.costLines.reduce((s, c) => s + c.amountEur, 0);
  r.carbonCostEur = carbonT * carbonPrice;
  r.annualCostDeltaEur = r.energyCostEur + r.carbonCostEur + r.opexEur;
  const totalKg = r.co2eKg.scope1 + (targetMethod === 'location' ? r.co2eKg.scope2Location : r.co2eKg.scope2Market) + r.co2eKg.scope3;
  r.shadowCostEur = (totalKg / 1000) * internalPrice;
  const saving = -r.annualCostDeltaEur;
  r.paybackYears = saving > 0 ? m.capexEur / saving : null;
  const savingShadow = saving - r.shadowCostEur;
  r.paybackWithShadowYears = savingShadow > 0 ? m.capexEur / savingShadow : null;
  const reductionT = -totalKg / 1000;
  r.abatementCostEurPerT = reductionT > 0 ? (m.capexEur / Math.max(1, m.lifetimeYears) + r.annualCostDeltaEur) / reductionT : null;
  r.fundingCo2SavingKg = fundingSaving(m, d.quantities, si, issues);
  return r;
}

/**
 * Funding-relevant CO2 saving per BAFA EEW information sheet (decision 2026-12-10:
 * BAFA factors only here). Grid electricity saved counts with the efficiency
 * factor, additional grid electricity (fuel switch) with the "additional" factor.
 */
function fundingSaving(m: Measure, quantities: { streamCode: string; activityType: string; quantity: number; unit: string }[], si: ScenarioInput, issues: ScenarioIssue[]): number | null {
  const byCode = new Map(si.fundingFactors.map((f) => [f.code, f]));
  let saving = 0;
  let any = false;
  for (const q of quantities) {
    if (q.activityType === 'electricity_grid') {
      const f = byCode.get(q.quantity < 0 ? 'electricity_grid.funding_bafa_efficiency' : 'electricity_grid.funding_bafa_additional');
      if (!f) continue;
      saving -= q.quantity * f.value;
      any = true;
      continue;
    }
    const f = si.fundingFactors.find((x) => x.activityType === q.activityType);
    if (!f) continue;
    const conv = si.fundingConversions.find((c) => c.activityType === q.activityType && c.fromUnit === q.unit);
    if (!conv) {
      issues.push({ code: 'funding_conversion_missing', measureId: m.id, params: { activityType: q.activityType, unit: q.unit } });
      return null;
    }
    saving -= q.quantity * conv.kwhHiPerUnit * f.value;
    any = true;
  }
  return any ? saving : null;
}

function targetResult(tg: Target, actuals: YearTotals[], years: ScenarioYear[]): TargetResult {
  const base = actuals.find((a) => a.year === tg.baseYear);
  const baseKg = base ? scopeValue(base, tg.scopes, tg.scope2Method) : 0;
  const targetKg = baseKg * (1 - tg.reductionPct / 100);
  const path: TargetPathPoint[] = [];
  for (let y = tg.baseYear; y <= tg.targetYear; y++) {
    const yr = years.find((x) => x.year === y);
    path.push({
      year: y,
      targetKg: baseKg - (baseKg - targetKg) * ((y - tg.baseYear) / (tg.targetYear - tg.baseYear)),
      valueKg: yr ? scopeValue(yr.totals, tg.scopes, tg.scope2Method) : null,
      kind: yr ? yr.kind : null,
    });
  }
  const end = path[path.length - 1]!;
  const value = end.valueKg;
  return {
    targetId: tg.id,
    nameKey: tg.nameKey,
    scopes: tg.scopes,
    scope2Method: tg.scope2Method,
    baseYear: tg.baseYear,
    targetYear: tg.targetYear,
    reductionPct: tg.reductionPct,
    baseKg,
    targetKg,
    path,
    valueAtTargetYearKg: value,
    gapKg: value === null ? null : value - targetKg,
    reductionAchievedPct: value === null || baseKg === 0 ? null : ((baseKg - value) / baseKg) * 100,
    reached: value === null ? null : value <= targetKg + 1e-6,
  };
}
