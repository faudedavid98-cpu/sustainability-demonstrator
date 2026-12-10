// Derivations for the info button: every total can be unfolded down to
// "quantity × factor × GWP" with source, version and sub-totals.
// The tree is language-neutral (translation keys + numbers); render.ts turns it into text.

import type {
  CalculationInput,
  CalculationOutput,
  CostBucket,
  DataQuality,
  EmissionBucket,
  GwpDerivation,
  Issue,
  PriceKind,
  ResolvedFactor,
  Scope2Method,
} from './model.ts';

export type ExplanationKind = 'total' | 'scope' | 'category' | 'source' | 'line' | 'cost_kind' | 'cost_line';

export interface MonthValue {
  month: string;
  quantity: number;
  value: number;
}

export interface GasTerm {
  gas: string;
  valuePerUnit: number; // kg gas per factor unit
  gasKg: number;
  gwp: number;
  gwpDerivation: GwpDerivation;
  co2eKg: number;
}

/** Leaf of an emission derivation: one stream × one factor. */
export interface EmissionLine {
  streamId: number;
  streamCode: string;
  /** Set if the quantity is the share of a parent meter given to this sub-meter. */
  allocation: {
    kind: 'sub_meter' | 'remainder';
    subStreamId: number | null;
    subStreamCode: string | null;
    /** Whole quantity of the parent meter in the same period selection. */
    parentQuantity: number;
  } | null;
  quantity: number;
  quantityUnit: string;
  quantityInFactorUnit: number;
  factorUnit: string;
  factor: ResolvedFactor;
  /** kg CO2e per factor unit = Σ gas value × GWP */
  co2ePerUnit: number;
  gases: GasTerm[];
  recordCount: number;
  quality: Record<DataQuality, number>;
  months: MonthValue[];
}

export interface CostLine {
  streamId: number | null;
  streamCode: string | null;
  costKind: PriceKind;
  priceId: number | null;
  basisQuantity: number;
  basisUnit: string;
  unitPriceEur: number;
  isShadow: boolean;
  months: MonthValue[];
}

export interface Explanation {
  /** Stable path id, e.g. 'scope:1/category:s1_stationary/source:11'. */
  id: string;
  kind: ExplanationKind;
  /** Translation key of the label (ghg.*, source.*, cost.*). */
  labelKey: string;
  value: number;
  unit: 'kg CO2e' | 'EUR';
  /** Share of the parent value (0..1), null for the root. */
  shareOfParent: number | null;
  children: Explanation[];
  emissionLine: EmissionLine | null;
  costLine: CostLine | null;
  /** Remarks that matter for this value (fallbacks, estimates, gaps). */
  notes: Issue[];
}

export interface EmissionExplainOptions {
  /** Scope 2 method for this tree; default: the configured total method. */
  scope2Method?: Scope2Method;
  scopes?: (1 | 2 | 3)[];
  /** Restrict to one org unit and its descendants. */
  orgUnitId?: number;
  /** Restrict to months 'YYYY-MM'. */
  months?: string[];
}

/** Builds the full derivation tree of the CO2e total: total → scope → category → source → line. */
export function explainEmissions(input: CalculationInput, output: CalculationOutput, opts: EmissionExplainOptions = {}): Explanation {
  const method = opts.scope2Method ?? output.config.scope2TotalMethod;
  const scopes = new Set(opts.scopes ?? [1, 2, 3]);
  const orgFilter = opts.orgUnitId === undefined ? null : descendants(input, opts.orgUnitId);
  const monthFilter = opts.months ? new Set(opts.months) : null;
  const buckets = output.emissions.filter(
    (b) =>
      scopes.has(b.scope) &&
      (b.scope !== 2 || b.scope2Method === method) &&
      (!orgFilter || orgFilter.has(b.orgUnitId)) &&
      (!monthFilter || monthFilter.has(b.month)),
  );
  const factorByKey = new Map(output.factors.map((f) => [f.key, f]));
  const streamById = new Map(input.streams.map((s) => [s.id, s]));
  const sourceById = new Map(input.sources.map((s) => [s.id, s]));
  const categories = [...input.categories].sort((a, b) => a.sortOrder - b.sortOrder);
  // whole parent meter quantity per stream × factor (one gas), for allocation shares
  const parentQty = new Map<string, number>();
  const firstGas = new Map(output.factors.map((f) => [f.key, f.gases[0]?.key]));
  for (const b of output.emissions) {
    if (!b.allocated || b.gasKey !== firstGas.get(b.factorKey)) continue;
    if (monthFilter && !monthFilter.has(b.month)) continue;
    const k = `${b.streamId}|${b.factorKey}`;
    parentQty.set(k, (parentQty.get(k) ?? 0) + b.quantity);
  }

  const root = node('total', 'total', method === 'market' ? 'result.total_market' : 'result.total_location', 'kg CO2e');
  for (const scope of [1, 2, 3] as const) {
    if (!scopes.has(scope)) continue;
    const scopeNode = node(`scope:${scope}`, 'scope', `ghg.scope${scope}`, 'kg CO2e');
    for (const cat of categories.filter((c) => c.scope === scope)) {
      const catBuckets = buckets.filter((b) => b.categoryCode === cat.code);
      if (catBuckets.length === 0) continue;
      const catNode = node(`${scopeNode.id}/category:${cat.code}`, 'category', cat.nameKey, 'kg CO2e');
      catNode.children = sourceTree(catBuckets, catNode.id, 'kg CO2e', sourceById, (sourceBuckets, id) =>
        emissionLines(sourceBuckets, id, factorByKey, streamById, output.issues, parentQty),
      );
      scopeNode.children.push(catNode);
    }
    root.children.push(scopeNode);
  }
  return finish(root, output.issues);
}

/** Cost derivation: total → cost kind → source → line (quantity × unit price). */
export function explainCosts(
  input: CalculationInput,
  output: CalculationOutput,
  opts: { includeShadow?: boolean; orgUnitId?: number; months?: string[] } = {},
): Explanation {
  const orgFilter = opts.orgUnitId === undefined ? null : descendants(input, opts.orgUnitId);
  const monthFilter = opts.months ? new Set(opts.months) : null;
  const buckets = output.costs.filter(
    (c) => (opts.includeShadow || !c.isShadow) && (!orgFilter || orgFilter.has(c.orgUnitId)) && (!monthFilter || monthFilter.has(c.month)),
  );
  const sourceById = new Map(input.sources.map((s) => [s.id, s]));
  const streamById = new Map(input.streams.map((s) => [s.id, s]));
  const root = node('total', 'total', opts.includeShadow ? 'cost.total_with_shadow' : 'cost.total', 'EUR');
  const kinds = [...new Set(buckets.map((b) => b.costKind))].sort();
  for (const kind of kinds) {
    const kindNode = node(`cost:${kind}`, 'cost_kind', `cost.${kind}`, 'EUR');
    kindNode.children = sourceTree(
      buckets.filter((b) => b.costKind === kind),
      kindNode.id,
      'EUR',
      sourceById,
      (sourceBuckets, id) => costLines(sourceBuckets, id, streamById),
    );
    root.children.push(kindNode);
  }
  return finish(root, output.issues);
}

/** Finds a node by id, e.g. to open the info panel of one value. */
export function findExplanation(root: Explanation, id: string): Explanation | null {
  if (root.id === id) return root;
  for (const c of root.children) {
    const hit = findExplanation(c, id);
    if (hit) return hit;
  }
  return null;
}

// ---------------------------------------------------------------------------

function node(id: string, kind: ExplanationKind, labelKey: string, unit: Explanation['unit']): Explanation {
  return { id, kind, labelKey, value: 0, unit, shareOfParent: null, children: [], emissionLine: null, costLine: null, notes: [] };
}

/** Sums leaves upwards, sets shares and attaches notes of the streams below. */
function finish(root: Explanation, issues: Issue[]): Explanation {
  const streamsBelow = (e: Explanation): Set<number> => {
    const s = new Set<number>();
    if (e.emissionLine) s.add(e.emissionLine.streamId);
    if (e.costLine?.streamId != null) s.add(e.costLine.streamId);
    for (const c of e.children) for (const id of streamsBelow(c)) s.add(id);
    return s;
  };
  const walk = (e: Explanation): number => {
    if (e.children.length > 0) e.value = e.children.reduce((sum, c) => sum + walk(c), 0);
    for (const c of e.children) c.shareOfParent = e.value !== 0 ? c.value / e.value : 0;
    if (e.kind === 'line' || e.kind === 'cost_line' || e.kind === 'source') {
      const ids = streamsBelow(e);
      e.notes = issues.filter((i) => i.streamId !== null && ids.has(i.streamId));
    }
    return e.value;
  };
  walk(root);
  root.notes = issues.filter((i) => i.severity !== 'info');
  return root;
}

function descendants(input: CalculationInput, orgUnitId: number): Set<number> {
  const out = new Set([orgUnitId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const o of input.orgUnits)
      if (o.parentId !== null && out.has(o.parentId) && !out.has(o.id)) {
        out.add(o.id);
        grew = true;
      }
  }
  return out;
}

interface SourceLike {
  id: number;
  parentId: number | null;
  nameKey: string;
  sortOrder: number;
}

/** Groups buckets by source and nests sources along their parent chain. */
function sourceTree<B extends { sourceId: number }>(
  buckets: B[],
  parentId: string,
  unit: Explanation['unit'],
  sourceById: Map<number, SourceLike>,
  leaves: (sourceBuckets: B[], nodeId: string) => Explanation[],
): Explanation[] {
  const used = new Set(buckets.map((b) => b.sourceId));
  // include ancestors so grouping sources (gas supply, fleet) appear as levels
  for (const id of [...used]) for (let p = sourceById.get(id)?.parentId; p != null; p = sourceById.get(p)?.parentId) used.add(p);
  const childrenOf = (pid: number | null) =>
    [...used]
      .map((id) => sourceById.get(id)!)
      .filter((s) => s && (s.parentId ?? null) === pid)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  const build = (s: SourceLike, prefix: string): Explanation => {
    const n = node(`${prefix}/source:${s.id}`, 'source', s.nameKey, unit);
    n.children = [...childrenOf(s.id).map((c) => build(c, n.id)), ...leaves(buckets.filter((b) => b.sourceId === s.id), n.id)];
    return n;
  };
  return childrenOf(null).map((s) => build(s, parentId));
}

function monthsOf<T extends { month: string }>(list: T[], qty: (t: T) => number, val: (t: T) => number): MonthValue[] {
  const m = new Map<string, MonthValue>();
  for (const b of list) {
    const cur = m.get(b.month) ?? { month: b.month, quantity: 0, value: 0 };
    cur.quantity += qty(b);
    cur.value += val(b);
    m.set(b.month, cur);
  }
  return [...m.values()].sort((a, b) => a.month.localeCompare(b.month));
}

function emissionLines(
  buckets: EmissionBucket[],
  prefix: string,
  factorByKey: Map<string, ResolvedFactor>,
  streamById: Map<number, { id: number; code: string }>,
  issues: Issue[],
  parentQty: Map<string, number>,
): Explanation[] {
  const groups = new Map<string, EmissionBucket[]>();
  for (const b of buckets) {
    const key = `${b.streamId}|${b.allocationStreamId ?? '-'}|${b.allocated ? 1 : 0}|${b.factorKey}`;
    const list = groups.get(key) ?? [];
    list.push(b);
    groups.set(key, list);
  }
  const out: Explanation[] = [];
  for (const [key, list] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const first = list[0]!;
    const factor = factorByKey.get(first.factorKey)!;
    // quantity: the same activity appears once per gas, so take it from one gas
    const gasKeys = [...new Set(list.map((b) => b.gasKey))];
    const oneGas = list.filter((b) => b.gasKey === gasKeys[0]);
    const quantity = oneGas.reduce((s, b) => s + b.quantity, 0);
    const quantityInFactorUnit = oneGas.reduce((s, b) => s + b.quantityInFactorUnit, 0);
    const quality: Record<DataQuality, number> = { measured: 0, calculated: 0, estimated: 0 };
    for (const b of oneGas) {
      quality.measured += b.quality.measured;
      quality.calculated += b.quality.calculated;
      quality.estimated += b.quality.estimated;
    }
    const gases: GasTerm[] = factor.gases.map((g) => {
      const rows = list.filter((b) => b.gasKey === g.key);
      const gasKg = rows.reduce((s, b) => s + b.gasKg, 0);
      return { gas: g.gas, valuePerUnit: g.valuePerUnit, gasKg, gwp: g.gwp, gwpDerivation: g.gwpDerivation, co2eKg: gasKg * g.gwp };
    });
    const value = gases.reduce((s, g) => s + g.co2eKg, 0);
    const stream = streamById.get(first.streamId);
    const sub = first.allocationStreamId !== null ? streamById.get(first.allocationStreamId) : undefined;
    const line: EmissionLine = {
      streamId: first.streamId,
      streamCode: stream?.code ?? String(first.streamId),
      allocation: first.allocated
        ? {
            kind: sub ? 'sub_meter' : 'remainder',
            subStreamId: sub?.id ?? null,
            subStreamCode: sub?.code ?? null,
            parentQuantity: parentQty.get(`${first.streamId}|${first.factorKey}`) ?? quantity,
          }
        : null,
      quantity,
      quantityUnit: first.quantityUnit,
      quantityInFactorUnit,
      factorUnit: factor.perUnitCode,
      factor,
      co2ePerUnit: factor.co2ePerUnit,
      gases,
      recordCount: oneGas.reduce((s, b) => s + b.recordCount, 0),
      quality,
      months: monthsOf(list, (b) => (b.gasKey === gasKeys[0] ? b.quantity : 0), (b) => b.co2eKg),
    };
    out.push({
      id: `${prefix}/line:${key}`,
      kind: 'line',
      labelKey: `factor.${factor.code}`,
      value,
      unit: 'kg CO2e',
      shareOfParent: null,
      children: [],
      emissionLine: line,
      costLine: null,
      notes: issues.filter((i) => i.streamId === first.streamId),
    });
  }
  return out;
}

function costLines(buckets: CostBucket[], prefix: string, streamById: Map<number, { id: number; code: string }>): Explanation[] {
  const groups = new Map<string, CostBucket[]>();
  for (const b of buckets) {
    const key = `${b.streamId ?? '-'}|${b.costKind}|${b.priceId ?? '-'}|${b.isShadow ? 1 : 0}`;
    const list = groups.get(key) ?? [];
    list.push(b);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([key, list]) => {
      const first = list[0]!;
      const stream = first.streamId !== null ? streamById.get(first.streamId) : undefined;
      return {
        id: `${prefix}/line:${key}`,
        kind: 'cost_line' as const,
        labelKey: `cost.${first.costKind}`,
        value: list.reduce((s, b) => s + b.amountEur, 0),
        unit: 'EUR' as const,
        shareOfParent: null,
        children: [],
        emissionLine: null,
        costLine: {
          streamId: first.streamId,
          streamCode: stream?.code ?? null,
          costKind: first.costKind,
          priceId: first.priceId,
          basisQuantity: list.reduce((s, b) => s + b.basisQuantity, 0),
          basisUnit: first.basisUnit,
          unitPriceEur: first.unitPriceEur,
          isShadow: first.isShadow,
          months: monthsOf(list, (b) => b.basisQuantity, (b) => b.amountEur),
        },
        notes: [],
      };
    });
}
