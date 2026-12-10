// Deterministic CO2e and cost calculation for one reporting year.
// Pure function: same input, same output. No database, no UI, no AI.

import { FactorResolver, sumCo2e } from './factors.ts';
import { GwpTable } from './gwp.ts';
import type {
  ActivityRecord,
  CalculationInput,
  CalculationOutput,
  CostBucket,
  DataQuality,
  DataStream,
  EmissionBucket,
  EmissionSource,
  EnergyContract,
  FactorAssignment,
  Issue,
  Price,
  PriceKind,
  ResolvedFactor,
  Scope2Method,
} from './model.ts';
import { monthKey, overlapShare, parseIsoUtc, yearCalendar, type YearCalendar } from './time.ts';
import { UnitTable } from './units.ts';

export const ENGINE_VERSION = '0.6.0';

/** A record (or the share of it) attributed to one target source. */
interface Slice {
  record: ActivityRecord;
  startMs: number;
  endMs: number;
  month: string;
  quantity: number; // in record unit, after year pro-rating and allocation
  sourceId: number;
  allocationStreamId: number | null;
  allocated: boolean;
}

interface Context {
  input: CalculationInput;
  cal: YearCalendar;
  units: UnitTable;
  resolver: FactorResolver;
  issues: Issue[];
  issueSeen: Set<string>;
  sourceById: Map<number, EmissionSource>;
  streamById: Map<number, DataStream>;
  orgCountry: Map<number, string>;
  orgParent: Map<number, number | null>;
  scopeOf: Map<string, 1 | 2 | 3>;
  /** Factors created by the engine (contract, fallback, RFI), not by the resolver. */
  extraFactors: Map<string, ResolvedFactor>;
  /** kWh per electricity contract in the year (all streams), for certificate coverage. */
  contractKwh: Map<number, number>;
  contractCache: Map<string, EnergyContract | null>;
}

function createContext(input: CalculationInput): Context {
  const issues: Issue[] = [];
  const gwp = new GwpTable(input.config.gwpSet, input.gwpValues, input.refrigerantComponents);
  return {
    input,
    cal: yearCalendar(input.reportingYear, input.config.timeZone),
    units: new UnitTable(input.units),
    resolver: new FactorResolver(input.factorSets, input.factors, input.adjustments, gwp, issues),
    issues,
    issueSeen: new Set(),
    sourceById: new Map(input.sources.map((s) => [s.id, s])),
    streamById: new Map(input.streams.map((s) => [s.id, s])),
    orgCountry: new Map(input.orgUnits.map((o) => [o.id, o.country])),
    orgParent: new Map(input.orgUnits.map((o) => [o.id, o.parentId])),
    scopeOf: new Map(input.categories.map((c) => [c.code, c.scope])),
    extraFactors: new Map(),
    contractKwh: new Map(),
    contractCache: new Map(),
  };
}

export function calculateYear(input: CalculationInput): CalculationOutput {
  const ctx = createContext(input);

  const recordsByStream = groupRecordsInYear(ctx);
  const assignmentsByStream = new Map<number, FactorAssignment[]>();
  for (const a of [...input.assignments].sort((x, y) => x.id - y.id)) {
    const list = assignmentsByStream.get(a.streamId) ?? [];
    list.push(a);
    assignmentsByStream.set(a.streamId, list);
  }

  // Streams that carry their own data (not sub-meters, not allocation bases).
  const basisIds = new Set<number>();
  const plans = new Map<number, AllocationPlan>();
  for (const stream of sortedById(input.streams)) {
    if (stream.partOfStreamId !== null) continue;
    const plan = allocationPlan(stream, ctx, assignmentsByStream);
    if (plan) {
      plans.set(stream.id, plan);
      if (plan.basis.id !== stream.id) basisIds.add(plan.basis.id);
    }
  }

  const slicesByStream = new Map<number, Slice[]>();
  for (const stream of sortedById(input.streams)) {
    if (stream.partOfStreamId !== null || basisIds.has(stream.id)) continue;
    const records = recordsByStream.get(stream.id) ?? [];
    const plan = plans.get(stream.id);
    slicesByStream.set(stream.id, plan ? allocate(stream, records, plan, recordsByStream, ctx) : wholeSlices(stream, records));
  }

  // electricity per contract over all streams (certificates cover the contract, not a meter)
  for (const [streamId, slices] of slicesByStream) {
    const stream = ctx.streamById.get(streamId)!;
    if (!(assignmentsByStream.get(streamId) ?? []).some((a) => a.scope2Method === 'location')) continue;
    const toKwh = ctx.units.factor(stream.unitCode, 'kWh') ?? 0;
    for (const s of slices) {
      const c = contractFor(ctx, stream, s.startMs);
      if (c) ctx.contractKwh.set(c.id, (ctx.contractKwh.get(c.id) ?? 0) + s.quantity * toKwh);
    }
  }

  const emissions = new BucketMap();
  for (const [streamId, slices] of slicesByStream) {
    const stream = ctx.streamById.get(streamId)!;
    const assignments = assignmentsByStream.get(streamId) ?? [];
    if (assignments.length === 0) continue; // e.g. PV generation, feed-in: no emissions
    for (const slice of slices) {
      for (const a of assignments) {
        if (!assignmentValid(a, slice.startMs)) continue;
        emitSlice(stream, slice, a, a.scope2Method, ctx, emissions);
        if (a.scope2Method === 'location') emitSlice(stream, slice, a, 'market', ctx, emissions);
      }
    }
    if (assignments.every((a) => !slices.some((s) => assignmentValid(a, s.startMs))) && slices.length > 0)
      issue(ctx, 'assignment_missing', 'warning', stream.id, stream.sourceId, { stream: stream.code });
  }
  for (const stream of input.streams) {
    if (stream.partOfStreamId !== null || basisIds.has(stream.id)) continue;
    if ((recordsByStream.get(stream.id)?.length ?? 0) > 0 && !assignmentsByStream.has(stream.id) && !NO_FACTOR_TYPES.has(stream.activityType))
      issue(ctx, 'assignment_missing', 'warning', stream.id, stream.sourceId, { stream: stream.code });
  }

  const emissionList = emissions.list();
  const costs = calculateCosts(ctx, slicesByStream, emissionList);

  return {
    engineVersion: ENGINE_VERSION,
    reportingYear: input.reportingYear,
    config: input.config,
    factors: [...ctx.resolver.resolved.values(), ...ctx.extraFactors.values()].sort((a, b) => a.key.localeCompare(b.key)),
    emissions: emissionList,
    costs,
    issues: dedupeIssues(ctx.issues),
  };
}

/** Activity types that carry no emission factor on purpose. */
const NO_FACTOR_TYPES = new Set(['electricity_consumption', 'electricity_pv', 'electricity_pv_feed_in']);

// ---------------------------------------------------------------------------
// Records of the reporting year
// ---------------------------------------------------------------------------

interface YearRecord {
  record: ActivityRecord;
  startMs: number;
  endMs: number;
  share: number; // part of the record inside the year
}

function groupRecordsInYear(ctx: Context): Map<number, YearRecord[]> {
  const { startMs: yStart, endMs: yEnd } = ctx.cal;
  const out = new Map<number, YearRecord[]>();
  for (const r of ctx.input.records) {
    const startMs = parseIsoUtc(r.periodStart);
    const endMs = parseIsoUtc(r.periodEnd);
    if (endMs <= yStart || startMs >= yEnd) continue;
    const share = overlapShare(startMs, endMs, yStart, yEnd);
    if (share < 1) {
      const stream = ctx.streamById.get(r.streamId);
      issue(ctx, 'period_crosses_year', 'warning', r.streamId, stream?.sourceId ?? null, { recordId: r.id, share: round(share, 4) });
    }
    const list = out.get(r.streamId) ?? [];
    list.push({ record: r, startMs: Math.max(startMs, yStart), endMs: Math.min(endMs, yEnd), share });
    out.set(r.streamId, list);
  }
  for (const list of out.values()) list.sort((a, b) => a.startMs - b.startMs || a.record.id - b.record.id);
  return out;
}

function wholeSlices(stream: DataStream, records: YearRecord[]): Slice[] {
  return records.map((y) => ({
    record: y.record,
    startMs: y.startMs,
    endMs: y.endMs,
    month: '',
    quantity: y.record.quantity * y.share,
    sourceId: stream.sourceId,
    allocationStreamId: null,
    allocated: false,
  }));
}

// ---------------------------------------------------------------------------
// Sub-meter allocation (no double counting)
// ---------------------------------------------------------------------------

interface AllocationPlan {
  basis: DataStream; // quantity the children are measured against
  children: DataStream[];
}

/**
 * Sub-meters hang either directly on the stream (gas: main meter -> furnace,
 * heating) or on a derived basis stream of the same source (electricity:
 * grid import is distributed by total consumption = grid + PV self use).
 */
function allocationPlan(
  stream: DataStream,
  ctx: Context,
  assignmentsByStream: Map<number, FactorAssignment[]>,
): AllocationPlan | null {
  const childrenOf = (id: number) => sortedById(ctx.input.streams.filter((s) => s.partOfStreamId === id));
  const direct = childrenOf(stream.id);
  if (direct.length > 0) return { basis: stream, children: direct };
  if (!assignmentsByStream.has(stream.id)) return null;
  const basis = sortedById(ctx.input.streams).find(
    (s) => s.id !== stream.id && s.sourceId === stream.sourceId && s.partOfStreamId === null && !assignmentsByStream.has(s.id) && childrenOf(s.id).length > 0,
  );
  if (!basis) return null;
  return { basis, children: childrenOf(basis.id) };
}

function allocate(
  stream: DataStream,
  records: YearRecord[],
  plan: AllocationPlan,
  recordsByStream: Map<number, YearRecord[]>,
  ctx: Context,
): Slice[] {
  const starts = records.map((r) => r.startMs);
  const n = records.length;
  const findIndex = (ms: number) => {
    // last parent record with start <= ms
    let lo = 0;
    let hi = n - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (starts[mid]! <= ms) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return found >= 0 && ms < records[found]!.endMs ? found : -1;
  };
  const sumInto = (streamId: number) => {
    const sums = new Float64Array(n);
    for (const y of recordsByStream.get(streamId) ?? []) {
      const i = findIndex(y.startMs);
      if (i >= 0) sums[i]! += y.record.quantity * y.share;
    }
    return sums;
  };
  const basisSums = plan.basis.id === stream.id ? Float64Array.from(records, (r) => r.record.quantity * r.share) : sumInto(plan.basis.id);
  const childSums = plan.children.map((c) => sumInto(c.id));

  const slices: Slice[] = [];
  let warnedExceeds = false;
  let warnedZero = false;
  for (let i = 0; i < n; i++) {
    const y = records[i]!;
    const qty = y.record.quantity * y.share;
    const basis = basisSums[i]!;
    let shares = childSums.map((c) => (basis > 0 ? c[i]! / basis : 0));
    const total = shares.reduce((a, b) => a + b, 0);
    if (basis <= 0 && qty !== 0 && !warnedZero) {
      warnedZero = true;
      issue(ctx, 'allocation_basis_zero', 'info', stream.id, stream.sourceId, { stream: stream.code, basis: plan.basis.code });
    }
    if (total > 1 + 1e-6) {
      if (!warnedExceeds) {
        warnedExceeds = true;
        issue(ctx, 'allocation_exceeds_parent', 'warning', stream.id, stream.sourceId, { stream: stream.code, share: round(total, 4) });
      }
      shares = shares.map((s) => s / total);
    }
    let allocatedQty = 0;
    plan.children.forEach((child, k) => {
      const q = qty * shares[k]!;
      if (q === 0) return;
      allocatedQty += q;
      slices.push({ record: y.record, startMs: y.startMs, endMs: y.endMs, month: '', quantity: q, sourceId: child.sourceId, allocationStreamId: child.id, allocated: true });
    });
    const rest = qty - allocatedQty;
    if (rest !== 0 || plan.children.length === 0)
      slices.push({ record: y.record, startMs: y.startMs, endMs: y.endMs, month: '', quantity: rest, sourceId: stream.sourceId, allocationStreamId: null, allocated: true });
  }
  return slices;
}

// ---------------------------------------------------------------------------
// Emissions
// ---------------------------------------------------------------------------

/** Parsed validity of rows with validFrom/validTo, computed once per row. */
const validityCache = new WeakMap<object, [number, number]>();
function validAt(row: { validFrom: string; validTo: string | null }, ms: number): boolean {
  let v = validityCache.get(row);
  if (!v) {
    v = [parseIsoUtc(row.validFrom), row.validTo === null ? Infinity : parseIsoUtc(row.validTo)];
    validityCache.set(row, v);
  }
  return v[0] <= ms && ms < v[1];
}

function assignmentValid(a: FactorAssignment, ms: number): boolean {
  return validAt(a, ms);
}

function registerFactor(ctx: Context, f: ResolvedFactor): ResolvedFactor {
  const known = ctx.extraFactors.get(f.key);
  if (known) return known;
  ctx.extraFactors.set(f.key, f);
  return f;
}

function countryOf(ctx: Context, sourceId: number): string {
  const s = ctx.sourceById.get(sourceId);
  return (s && ctx.orgCountry.get(s.orgUnitId)) ?? 'DE';
}

function locationFactor(stream: DataStream, slice: Slice, a: FactorAssignment, method: Scope2Method | null, ctx: Context): ResolvedFactor | null {
  const context = { streamId: stream.id, sourceId: stream.sourceId };
  let f = ctx.resolver.resolve(
    {
      code: a.factorCode,
      boundary: a.boundary,
      scope2Method: method,
      region: countryOf(ctx, stream.sourceId),
      year: ctx.input.reportingYear,
      supplierRef: slice.record.supplierRef,
    },
    context,
  );
  if (!f) {
    issue(ctx, 'factor_missing', 'error', stream.id, stream.sourceId, { code: a.factorCode, stream: stream.code });
    return null;
  }
  const m = ctx.input.config.aviationRfiMultiplier;
  if (m !== 1 && ctx.input.config.aviationActivityTypes.includes(stream.activityType)) {
    f = withRfi(ctx, f, m);
    issue(ctx, 'rfi_applied', 'info', stream.id, stream.sourceId, { code: a.factorCode, multiplier: m });
  }
  return f;
}

/** Adds the non-CO2 effect of flights as an extra row: CO2 × (multiplier - 1). */
function withRfi(ctx: Context, f: ResolvedFactor, multiplier: number): ResolvedFactor {
  const co2 = f.gases.filter((g) => g.gas === 'CO2' || g.gas === 'CO2e').reduce((s, g) => s + g.valuePerUnit * g.gwp, 0);
  const gases = [
    ...f.gases,
    {
      key: `rfi${multiplier}`,
      gas: 'RFI',
      factorId: null,
      valuePerUnit: co2 * (multiplier - 1),
      gwp: 1,
      gwpDerivation: { gwpSet: 'RFI', gas: 'RFI', value: 1, components: null, note: `rfi_multiplier:${multiplier}` },
    },
  ];
  return registerFactor(ctx, { ...f, key: `${f.key}:rfi${multiplier}`, gases, co2ePerUnit: sumCo2e(gases) });
}

/** Energy carrier of a contract that covers an activity type. */
const CARRIER_OF: Record<string, EnergyContract['carrier']> = {
  electricity_grid: 'electricity',
  natural_gas: 'natural_gas',
  district_heat: 'district_heat',
};

function contractFor(ctx: Context, stream: DataStream, ms: number): EnergyContract | null {
  const carrier = CARRIER_OF[stream.activityType];
  if (!carrier) return null;
  const month = monthKey(ctx.cal, ms);
  const cacheKey = `${stream.id}|${month}`;
  if (ctx.contractCache.has(cacheKey)) return ctx.contractCache.get(cacheKey)!;
  const result = findContract(ctx, stream, ms, carrier);
  // contracts start and end at local month boundaries in practice; cache per month
  ctx.contractCache.set(cacheKey, result);
  return result;
}

function findContract(ctx: Context, stream: DataStream, ms: number, carrier: EnergyContract['carrier']): EnergyContract | null {
  const source = ctx.sourceById.get(stream.sourceId);
  if (!source) return null;
  const ancestors = new Set<number>();
  for (let o: number | null | undefined = source.orgUnitId; o != null; o = ctx.orgParent.get(o)) ancestors.add(o);
  const matches = ctx.input.contracts.filter(
    (c) =>
      c.carrier === carrier &&
      ancestors.has(c.orgUnitId) &&
      validAt(c, ms),
  );
  // the most specific org unit wins (deepest in the tree), then the newest
  const depth = (orgId: number) => {
    let d = 0;
    for (let o = ctx.orgParent.get(orgId); o != null; o = ctx.orgParent.get(o)) d++;
    return d;
  };
  matches.sort((a, b) => depth(b.orgUnitId) - depth(a.orgUnitId) || b.validFrom.localeCompare(a.validFrom) || b.id - a.id);
  return matches[0] ?? null;
}

function emitSlice(
  stream: DataStream,
  slice: Slice,
  a: FactorAssignment,
  method: Scope2Method | null,
  ctx: Context,
  buckets: BucketMap,
): void {
  if (method !== 'market') {
    const f = locationFactor(stream, slice, a, method, ctx);
    if (f) addEmission(stream, slice, a, method, f, slice.quantity, ctx, buckets);
    return;
  }
  // Market-based Scope 2 (decision O-11): supplier factor from the contract;
  // certificates cover their share; without contract value: location factor as marked fallback.
  const contract = contractFor(ctx, stream, slice.startMs);
  const fallback = () => {
    const loc = locationFactor(stream, slice, a, 'location', ctx);
    if (!loc) return null;
    return registerFactor(ctx, {
      ...loc,
      key: `fallback:${loc.key}`,
      scope2Method: 'market',
      provenance: { ...loc.provenance, kind: 'fallback', note: 'market_fallback_location' },
    });
  };
  if (!contract || contract.supplierFactorKgPerKwh === null) {
    issue(ctx, contract ? 'market_fallback_location' : 'contract_missing', 'warning', stream.id, stream.sourceId, { stream: stream.code });
    const f = fallback();
    if (f) addEmission(stream, slice, a, 'market', f, slice.quantity, ctx, buckets);
    return;
  }
  const contractFactor = registerFactor(ctx, {
    key: `contract:${contract.id}`,
    code: a.factorCode,
    boundary: a.boundary,
    scope2Method: 'market',
    perUnitCode: 'kWh',
    gases: [
      {
        key: `c${contract.id}`,
        gas: 'CO2',
        factorId: null,
        valuePerUnit: contract.supplierFactorKgPerKwh,
        gwp: 1,
        gwpDerivation: { gwpSet: ctx.input.config.gwpSet, gas: 'CO2', value: 1, components: null, note: 'supplier_disclosure' },
      },
    ],
    co2ePerUnit: contract.supplierFactorKgPerKwh,
    provenance: {
      kind: 'contract',
      factorSetId: null,
      publisher: contract.supplier,
      title: contract.product,
      version: null,
      url: null,
      license: null,
      sourceRef: 'Stromkennzeichnung',
      region: null,
      validYear: ctx.input.reportingYear,
      note: null,
      adjustment: null,
      contract: { id: contract.id, supplier: contract.supplier, product: contract.product, certificateType: contract.certificateType },
    },
  });
  let coveredShare = 1;
  if ((contract.certificateType === 'GO' || contract.certificateType === 'PPA') && contract.certificateMwh !== null) {
    const kwh = ctx.contractKwh.get(contract.id) ?? 0;
    coveredShare = kwh > 0 ? Math.min(1, (contract.certificateMwh * 1000) / kwh) : 1;
    if (coveredShare < 1)
      issue(ctx, 'certificates_insufficient', 'warning', stream.id, stream.sourceId, {
        contract: contract.id,
        certificateMwh: contract.certificateMwh,
        consumptionMwh: round(kwh / 1000, 1),
      });
  }
  if (coveredShare > 0) addEmission(stream, slice, a, 'market', contractFactor, slice.quantity * coveredShare, ctx, buckets);
  if (coveredShare < 1) {
    const f = fallback();
    if (f) addEmission(stream, slice, a, 'market', f, slice.quantity * (1 - coveredShare), ctx, buckets);
  }
}

function addEmission(
  stream: DataStream,
  slice: Slice,
  a: FactorAssignment,
  scope2Method: Scope2Method | null,
  f: ResolvedFactor,
  quantity: number,
  ctx: Context,
  buckets: BucketMap,
): void {
  const conv = ctx.units.factor(slice.record.unitCode, f.perUnitCode);
  if (conv === null) {
    issue(ctx, 'unit_mismatch', 'error', stream.id, stream.sourceId, { stream: stream.code, from: slice.record.unitCode, to: f.perUnitCode });
    return;
  }
  const scope = ctx.scopeOf.get(a.resultCategoryCode);
  if (!scope) return;
  const source = ctx.sourceById.get(slice.sourceId)!;
  const month = monthKey(ctx.cal, slice.startMs);
  const qFactorUnit = quantity * conv;
  const method = scope === 2 ? scope2Method : null;
  const supplierRef = slice.record.supplierRef ?? null;
  const prefix = `${month}|${stream.id}|${slice.sourceId}|${slice.allocationStreamId ?? '-'}|${a.resultCategoryCode}|${method ?? '-'}|${a.id}|${supplierRef ?? '-'}|${f.key}|`;
  for (const g of f.gases) {
    const gasKg = qFactorUnit * g.valuePerUnit;
    buckets.add(prefix + g.key, quantity, qFactorUnit, gasKg, g.gwp, slice.record.dataQuality, () => ({
      month,
      streamId: stream.id,
      sourceId: slice.sourceId,
      orgUnitId: source.orgUnitId,
      categoryCode: a.resultCategoryCode,
      scope,
      scope2Method: method,
      factorKey: f.key,
      gasKey: g.key,
      gas: g.gas,
      quantity: 0,
      quantityUnit: slice.record.unitCode,
      quantityInFactorUnit: 0,
      gasKg: 0,
      gwp: g.gwp,
      co2eKg: 0,
      recordCount: 0,
      quality: { measured: 0, calculated: 0, estimated: 0 },
      allocationStreamId: slice.allocationStreamId,
      allocated: slice.allocated,
      assignmentId: a.id,
      supplierRef,
    }));
  }
}

class BucketMap {
  private readonly map = new Map<string, EmissionBucket>();

  /** Adds to the bucket with the given key; `make` builds it on first use. */
  add(key: string, quantity: number, qFactorUnit: number, gasKg: number, gwp: number, dq: DataQuality, make: () => EmissionBucket): void {
    let cur = this.map.get(key);
    if (!cur) {
      cur = make();
      this.map.set(key, cur);
    }
    cur.quantity += quantity;
    cur.quantityInFactorUnit += qFactorUnit;
    cur.gasKg += gasKg;
    cur.co2eKg += gasKg * gwp;
    cur.recordCount += 1;
    cur.quality[dq] += quantity;
  }

  /** Sorted buckets; `recordCounts` (key prefix → count) restores counts after recalculateFactors. */
  list(recordCounts?: Map<string, number>): EmissionBucket[] {
    const sorted = [...this.map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    if (recordCounts)
      for (const [key, b] of sorted) {
        const prefix = key.slice(0, key.indexOf(`|${b.factorKey}|`) + 1);
        const n = recordCounts.get(prefix);
        if (n !== undefined) b.recordCount = n;
      }
    return sorted.map(([, v]) => v);
  }
}

// ---------------------------------------------------------------------------
// Costs
// ---------------------------------------------------------------------------

const QUANTITY_PRICE_KINDS: PriceKind[] = [
  'energy_work',
  'grid_fee',
  'fuel',
  'feed_in',
  'charging_revenue',
  'material',
  'freight',
  'travel',
  'waste_disposal',
  'scrap_revenue',
];
/** Price kinds that are revenue (negative cost). */
const REVENUE_KINDS = new Set<PriceKind>(['feed_in', 'charging_revenue', 'scrap_revenue']);

function priceFor(ctx: Context, kind: PriceKind, activityType: string | null, ms: number, contractId: number | null): Price | null {
  const valid = ctx.input.prices.filter(
    (p) =>
      p.kind === kind &&
      (activityType === null || p.activityType === activityType) &&
      validAt(p, ms) &&
      (p.contractId === null || p.contractId === contractId),
  );
  const pick = (scenario: boolean) =>
    valid
      .filter((p) => p.isScenario === scenario)
      .sort((a, b) => Number(b.contractId !== null) - Number(a.contractId !== null) || b.validFrom.localeCompare(a.validFrom) || b.id - a.id)[0] ?? null;
  if (ctx.input.config.useScenarioPrices) return pick(true) ?? pick(false);
  return pick(false);
}

class CostMap {
  private readonly map = new Map<string, CostBucket>();
  add(b: CostBucket): void {
    const key = [b.month, b.streamId ?? '-', b.sourceId, b.costKind, b.priceId ?? '-', b.isShadow ? 1 : 0].join('|');
    const cur = this.map.get(key);
    if (!cur) {
      this.map.set(key, { ...b });
      return;
    }
    cur.basisQuantity += b.basisQuantity;
    cur.amountEur += b.amountEur;
  }
  list(): CostBucket[] {
    return [...this.map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map(([, v]) => v);
  }
}

function calculateCosts(ctx: Context, slicesByStream: Map<number, Slice[]>, emissions: EmissionBucket[]): CostBucket[] {
  const costs = new CostMap();
  const missing = new Set<string>();

  // 1. quantity-based prices (energy, grid fee, fuel, feed-in revenue)
  for (const [streamId, slices] of slicesByStream) {
    const stream = ctx.streamById.get(streamId)!;
    const kinds = QUANTITY_PRICE_KINDS.filter((k) => ctx.input.prices.some((p) => p.kind === k && p.activityType === stream.activityType));
    if (kinds.length === 0) continue;
    for (const slice of slices) {
      const contract = contractFor(ctx, stream, slice.startMs);
      const month = monthKey(ctx.cal, slice.startMs);
      const source = ctx.sourceById.get(slice.sourceId)!;
      for (const kind of kinds) {
        const p = priceFor(ctx, kind, stream.activityType, slice.startMs, contract?.id ?? null);
        if (!p) {
          const k = `${stream.id}|${kind}`;
          if (!missing.has(k)) {
            missing.add(k);
            issue(ctx, 'price_missing', 'warning', stream.id, stream.sourceId, { stream: stream.code, kind });
          }
          continue;
        }
        const conv = ctx.units.factor(slice.record.unitCode, p.perUnitCode);
        if (conv === null) {
          issue(ctx, 'unit_mismatch', 'error', stream.id, stream.sourceId, { stream: stream.code, from: slice.record.unitCode, to: p.perUnitCode });
          continue;
        }
        const basis = slice.quantity * conv;
        const sign = REVENUE_KINDS.has(kind) ? -1 : 1;
        costs.add({
          month,
          streamId: stream.id,
          sourceId: slice.sourceId,
          orgUnitId: source.orgUnitId,
          costKind: kind,
          priceId: p.id,
          basisQuantity: basis,
          basisUnit: p.perUnitCode,
          unitPriceEur: p.valueEur,
          amountEur: sign * basis * p.valueEur,
          isShadow: false,
        });
      }
    }
  }

  // 2. capacity price: yearly peak load of interval-metered grid connections, spread evenly over months
  for (const stream of sortedById(ctx.input.streams)) {
    if (stream.activityType !== 'electricity_grid' || stream.partOfStreamId !== null) continue;
    if (stream.resolution !== 'hour' && stream.resolution !== '15min') continue;
    const slices = slicesByStream.get(stream.id) ?? [];
    const perRecord = new Map<number, { kwh: number; hours: number }>();
    for (const s of slices) {
      const cur = perRecord.get(s.record.id) ?? { kwh: 0, hours: (s.endMs - s.startMs) / 3_600_000 };
      cur.kwh += s.quantity * (ctx.units.factor(s.record.unitCode, 'kWh') ?? 0);
      perRecord.set(s.record.id, cur);
    }
    let peakKw = 0;
    for (const v of perRecord.values()) if (v.hours > 0) peakKw = Math.max(peakKw, v.kwh / v.hours);
    if (peakKw === 0) continue;
    const p = priceFor(ctx, 'energy_capacity', stream.activityType, ctx.cal.startMs, null);
    if (!p) continue;
    const source = ctx.sourceById.get(stream.sourceId)!;
    for (let m = 0; m < 12; m++) {
      costs.add({
        month: `${ctx.cal.year}-${String(m + 1).padStart(2, '0')}`,
        streamId: stream.id,
        sourceId: stream.sourceId,
        orgUnitId: source.orgUnitId,
        costKind: 'energy_capacity',
        priceId: p.id,
        basisQuantity: peakKw / 12,
        basisUnit: 'kW',
        unitPriceEur: p.valueEur,
        amountEur: (peakKw * p.valueEur) / 12,
        isShadow: false,
      });
    }
  }

  addCarbonCosts(ctx, emissions, costs);
  return costs.list();
}

/** 3. Carbon prices on emission buckets (market price on fuel combustion, internal shadow price on every tonne). */
function addCarbonCosts(ctx: Context, emissions: EmissionBucket[], costs: CostMap): void {
  const monthStart = (month: string) => ctx.cal.monthStartsMs[Number(month.slice(5)) - 1]!;
  for (const b of emissions) {
    const t = b.co2eKg / 1000;
    const factor = ctx.resolver.resolved.get(b.factorKey);
    const isFuelCombustion =
      (b.categoryCode === 's1_stationary' || b.categoryCode === 's1_mobile') && factor?.boundary === 'combustion' && b.gas !== 'RFI';
    if (isFuelCombustion) {
      // BEHG today; with scenario prices, EU ETS 2 replaces it once valid
      const ets2 = ctx.input.config.useScenarioPrices ? priceFor(ctx, 'carbon_ets2', null, monthStart(b.month), null) : null;
      const p = ets2 ?? priceFor(ctx, 'carbon_behg', null, monthStart(b.month), null);
      if (p) {
        costs.add({
          month: b.month,
          streamId: b.streamId,
          sourceId: b.sourceId,
          orgUnitId: b.orgUnitId,
          costKind: p.kind,
          priceId: p.id,
          basisQuantity: t,
          basisUnit: 't',
          unitPriceEur: p.valueEur,
          amountEur: t * p.valueEur,
          isShadow: false,
        });
      }
    }
    // internal carbon price: shadow costs on every tonne (Scope 2 only in the total method)
    if (b.scope === 2 && b.scope2Method !== ctx.input.config.scope2TotalMethod) continue;
    const price = ctx.input.config.internalCarbonPriceEurPerT;
    costs.add({
      month: b.month,
      streamId: b.streamId,
      sourceId: b.sourceId,
      orgUnitId: b.orgUnitId,
      costKind: 'carbon_internal',
      priceId: null,
      basisQuantity: t,
      basisUnit: 't',
      unitPriceEur: price,
      amountEur: t * price,
      isShadow: true,
    });
  }
}

// ---------------------------------------------------------------------------
// Re-apply factors (AP17)
// ---------------------------------------------------------------------------

/** Issues that depend on the factors; recalculateFactors rebuilds them. */
const FACTOR_ISSUES = new Set<Issue['code']>([
  'factor_missing',
  'factor_region_fallback',
  'factor_year_mismatch',
  'gwp_basis_ar5',
  'gwp_missing',
  'rfi_applied',
  'market_fallback_location',
  'contract_missing',
  'certificates_insufficient',
]);

const QUALITIES: DataQuality[] = ['measured', 'calculated', 'estimated'];
const CARBON_KINDS = new Set<PriceKind>(['carbon_behg', 'carbon_ets2', 'carbon_internal']);

/**
 * Recalculates a year after factors or factor adjustments changed, without
 * the raw records (the kiosk snapshot has none, AP17).
 *
 * The engine is linear in the factors: each emission bucket keeps the
 * activity quantity it was built from (per assignment, supplier, month and
 * data quality). This function runs the same factor steps as calculateYear
 * on those quantities: factor lookup with the adjustments of `input`, RFI,
 * market-based Scope 2 with certificates and fallback, then the carbon
 * prices. Quantity-based costs (energy, grid, capacity) do not depend on
 * factors and are taken over unchanged. Result: the same output as
 * calculateYear on the full records with the new adjustments.
 */
export function recalculateFactors(input: CalculationInput, previous: CalculationOutput): CalculationOutput {
  if (previous.reportingYear !== input.reportingYear) throw new Error('recalculateFactors: Jahr passt nicht zum Ergebnis');
  const ctx = createContext(input);
  const assignmentById = new Map(input.assignments.map((a) => [a.id, a]));

  // 1. activity quantities per origin (one origin = one emitSlice call of calculateYear)
  interface Origin {
    first: EmissionBucket;
    method: Scope2Method | null;
    factorKeys: Set<string>;
    quality: Record<DataQuality, number>;
    recordCount: number;
  }
  const origins = new Map<string, Origin>();
  for (const b of previous.emissions) {
    const a = assignmentById.get(b.assignmentId);
    if (!a) throw new Error(`recalculateFactors: Zuordnung ${b.assignmentId} fehlt`);
    const method = b.scope === 2 ? b.scope2Method : a.scope2Method;
    const key = `${b.month}|${b.streamId}|${b.sourceId}|${b.allocationStreamId ?? '-'}|${b.categoryCode}|${method ?? '-'}|${b.assignmentId}|${b.supplierRef ?? '-'}|${b.quantityUnit}`;
    let o = origins.get(key);
    if (!o) {
      o = { first: b, method, factorKeys: new Set(), quality: { measured: 0, calculated: 0, estimated: 0 }, recordCount: 0 };
      origins.set(key, o);
    }
    // every gas row of a factor carries the full quantity: count each factor once
    if (o.factorKeys.has(b.factorKey)) continue;
    o.factorKeys.add(b.factorKey);
    for (const q of QUALITIES) o.quality[q] += b.quality[q];
    o.recordCount = Math.max(o.recordCount, b.recordCount);
  }

  const monthStartMs = (month: string) => ctx.cal.monthStartsMs[Number(month.slice(5)) - 1]!;
  const sliceOf = (o: Origin, quality: DataQuality, quantity: number): Slice => {
    const b = o.first;
    const startMs = monthStartMs(b.month);
    const m = Number(b.month.slice(5));
    const endMs = m < 12 ? monthStartMs(`${b.month.slice(0, 5)}${String(m + 1).padStart(2, '0')}`) : ctx.cal.endMs;
    return {
      record: { id: 0, streamId: b.streamId, periodStart: '', periodEnd: '', quantity, unitCode: b.quantityUnit, dataQuality: quality, spendEur: null, supplierRef: b.supplierRef },
      startMs,
      endMs,
      month: b.month,
      quantity,
      sourceId: b.sourceId,
      allocationStreamId: b.allocationStreamId,
      allocated: b.allocated,
    };
  };

  // 2. kWh per contract (certificate coverage), counted once per stream like calculateYear
  const firstLocation = new Map<number, number>();
  for (const a of [...input.assignments].sort((x, y) => x.id - y.id))
    if (a.scope2Method === 'location' && !firstLocation.has(a.streamId)) firstLocation.set(a.streamId, a.id);
  for (const o of origins.values()) {
    if (o.method !== 'location' || firstLocation.get(o.first.streamId) !== o.first.assignmentId) continue;
    const stream = ctx.streamById.get(o.first.streamId)!;
    const toKwh = ctx.units.factor(stream.unitCode, 'kWh') ?? 0;
    const c = contractFor(ctx, stream, monthStartMs(o.first.month));
    const qty = QUALITIES.reduce((s, q) => s + o.quality[q], 0);
    if (c) ctx.contractKwh.set(c.id, (ctx.contractKwh.get(c.id) ?? 0) + qty * toKwh);
  }

  // 3. emissions with the current factors
  const buckets = new BucketMap();
  const countByPrefix = new Map<string, number>();
  for (const o of [...origins.values()].sort((x, y) => x.first.streamId - y.first.streamId || x.first.assignmentId - y.first.assignmentId)) {
    const stream = ctx.streamById.get(o.first.streamId)!;
    const a = assignmentById.get(o.first.assignmentId)!;
    const used = QUALITIES.filter((q) => o.quality[q] !== 0);
    // a zero quantity still makes a (zero) bucket in calculateYear
    if (used.length === 0) emitSlice(stream, sliceOf(o, 'measured', 0), a, o.method, ctx, buckets);
    for (const q of used) emitSlice(stream, sliceOf(o, q, o.quality[q]), a, o.method, ctx, buckets);
    const b = o.first;
    countByPrefix.set(
      `${b.month}|${b.streamId}|${b.sourceId}|${b.allocationStreamId ?? '-'}|${b.categoryCode}|${b.scope === 2 ? (o.method ?? '-') : '-'}|${b.assignmentId}|${b.supplierRef ?? '-'}|`,
      o.recordCount,
    );
  }
  const emissionList = buckets.list(countByPrefix);

  // 4. costs: quantity-based ones unchanged, carbon prices from the new emissions
  const costs = new CostMap();
  for (const c of previous.costs) if (!CARBON_KINDS.has(c.costKind)) costs.add(c);
  addCarbonCosts(ctx, emissionList, costs);

  return {
    engineVersion: ENGINE_VERSION,
    reportingYear: input.reportingYear,
    config: input.config,
    factors: [...ctx.resolver.resolved.values(), ...ctx.extraFactors.values()].sort((a, b) => a.key.localeCompare(b.key)),
    emissions: emissionList,
    costs: costs.list(),
    issues: dedupeIssues([...previous.issues.filter((i) => !FACTOR_ISSUES.has(i.code)), ...ctx.issues]),
  };
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function sortedById<T extends { id: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.id - b.id);
}

function issue(
  ctx: Context,
  code: Issue['code'],
  severity: Issue['severity'],
  streamId: number | null,
  sourceId: number | null,
  params: Record<string, string | number>,
): void {
  const key = `${code}|${streamId}|${JSON.stringify(params)}`;
  if (ctx.issueSeen.has(key)) return;
  ctx.issueSeen.add(key);
  ctx.issues.push({ code, severity, streamId, sourceId, params });
}

function dedupeIssues(list: Issue[]): Issue[] {
  const seen = new Set<string>();
  return list.filter((i) => {
    const key = `${i.code}|${i.streamId}|${JSON.stringify(i.params)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function round(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}
