/**
 * Generic drilldown model (AP9): one tree per year and Scope-2 method,
 * built from the derivation tree of the calculation core:
 *
 *   total → scope → category → source (→ sub-source) → line (quantity × factor)
 *
 * Every node carries CO2e and Euro so the unit switch keeps the level.
 * Euro (Davids Wahl 2026-12-10): real costs as main value, internal CO2
 * price as a separate shadow value.
 *
 * Real costs come from the core's cost buckets. A source that shows up in
 * several categories (e.g. the furnace in Scope 1 and in Scope 3 cat. 3
 * upstream) carries its costs only in its own category, so nothing is
 * counted twice. The shadow value is CO2e of the node × internal price.
 */
import { explainCosts, explainEmissions, type Explanation, type Scope2Method } from '@sustainability/core';
import type { AppData, YearData } from '../data/appData';
import { SCENE_ASSETS, assetByAnchor } from './sceneAssets';

export type ValueUnit = 'co2e' | 'eur';

export type DrillKind = 'total' | 'scope' | 'category' | 'source' | 'line' | 'asset' | 'extra';

export interface DrillNode {
  /** Stable across years and methods, e.g. 'scope:1/category:s1_stationary/source:10'. */
  id: string;
  kind: DrillKind;
  labelKey: string;
  scope: 1 | 2 | 3 | null;
  categoryCode: string | null;
  sourceId: number | null;
  sourceCode: string | null;
  co2eKg: number;
  /** Real costs in € (negative = revenue). */
  realEur: number;
  /** Internal CO2 price × CO2e, not an expense. */
  shadowEur: number;
  parentId: string | null;
  childIds: string[];
  /** Child ids only shown in the Euro view (e.g. PV feed-in revenue). */
  euroOnlyChildIds: string[];
  /** Derivation node of the core (null for assets and extras). */
  emission: Explanation | null;
  /** Cost lines (quantity × price) that belong directly to this node. */
  costLines: Explanation[];
  /**
   * Where the real costs of this node are: 'own' (cost data below this node),
   * 'elsewhere' (counted in another category, e.g. energy upstream is paid with
   * the energy bill in Scope 1/2) or 'none' (no cost data, e.g. purchased goods).
   * A real value of 0 € is only shown for 'own'.
   */
  costState: CostState;
}

export type CostState = 'own' | 'elsewhere' | 'none';

/** Combined cost state of several parts: own if any part has own costs, elsewhere only if all parts are paid elsewhere. */
export function combineCostState(states: CostState[]): CostState {
  if (states.includes('own')) return 'own';
  if (states.length > 0 && states.every((s) => s === 'elsewhere')) return 'elsewhere';
  return 'none';
}

export interface YearModel {
  year: number;
  method: Scope2Method;
  internalPriceEurPerT: number;
  nodes: Map<string, DrillNode>;
  root: DrillNode;
  emissionRoot: Explanation;
  costRoot: Explanation;
}

const sourceIdOf = (id: string): number | null => {
  const m = /source:(\d+)$/.exec(id);
  return m ? Number(m[1]) : null;
};

export function buildYearModel(data: AppData, yd: YearData, method: Scope2Method): YearModel {
  const { input, output } = yd;
  const price = data.config.internalCarbonPriceEurPerT;
  const emissionRoot = explainEmissions(input, output, { scope2Method: method });
  const costRoot = explainCosts(input, output, { includeShadow: false });

  const sourceById = new Map(input.sources.map((s) => [s.id, s]));

  // Real cost lines per source (direct children of a source node in the cost tree).
  const costLinesBySource = new Map<number, Explanation[]>();
  const walkCost = (e: Explanation, sourceId: number | null) => {
    if (e.kind === 'cost_line' && sourceId !== null) {
      const list = costLinesBySource.get(sourceId) ?? [];
      list.push(e);
      costLinesBySource.set(sourceId, list);
    }
    const own = e.kind === 'source' ? sourceIdOf(e.id) : sourceId;
    for (const c of e.children) walkCost(c, own);
  };
  walkCost(costRoot, null);
  const directCost = (sourceId: number) => (costLinesBySource.get(sourceId) ?? []).reduce((s, l) => s + l.value, 0);

  const nodes = new Map<string, DrillNode>();
  const attributed = new Set<number>();

  const build = (e: Explanation, parent: DrillNode | null, scope: 1 | 2 | 3 | null, category: string | null): DrillNode => {
    const sourceId = e.kind === 'source' ? sourceIdOf(e.id) : null;
    const src = sourceId !== null ? sourceById.get(sourceId) : undefined;
    const ownScope = e.kind === 'scope' ? (Number(e.id.split(':')[1]) as 1 | 2 | 3) : scope;
    const ownCategory = e.kind === 'category' ? e.id.split('category:')[1]!.split('/')[0]! : category;
    const node: DrillNode = {
      id: e.id,
      kind: e.kind === 'total' ? 'total' : e.kind === 'scope' ? 'scope' : e.kind === 'category' ? 'category' : e.kind === 'source' ? 'source' : 'line',
      labelKey: e.labelKey,
      scope: ownScope,
      categoryCode: ownCategory,
      sourceId,
      sourceCode: src?.code ?? null,
      co2eKg: e.value,
      realEur: 0,
      shadowEur: (e.value / 1000) * price,
      parentId: parent?.id ?? null,
      childIds: [],
      euroOnlyChildIds: [],
      emission: e,
      costLines: [],
      costState: 'none',
    };
    nodes.set(node.id, node);
    for (const c of e.children) node.childIds.push(build(c, node, ownScope, ownCategory).id);

    // Real costs: a source's own costs count only in its own category.
    if (node.kind === 'source' && src && src.ghgCategoryCode === ownCategory) {
      node.costLines = costLinesBySource.get(src.id) ?? [];
      node.realEur = directCost(src.id);
      attributed.add(src.id);
    }
    if (node.kind !== 'line') {
      for (const id of node.childIds) {
        const child = nodes.get(id)!;
        if (child.kind !== 'line') node.realEur += child.realEur;
      }
    }
    const childStates = node.childIds.map((id) => nodes.get(id)!).filter((c) => c.kind !== 'line').map((c) => c.costState);
    if (node.kind === 'total' || node.costLines.length > 0) node.costState = 'own';
    else if (node.kind === 'source' && src && costLinesBySource.has(src.id)) node.costState = combineCostState(['elsewhere', ...childStates]);
    else node.costState = combineCostState(childStates);
    return node;
  };
  const root = build(emissionRoot, null, null, null);

  // Costs of sources without emissions in the tree: own nodes. A source whose
  // parent source or category is in the tree (e.g. paint under purchased goods
  // while its factor is missing) sits there; others (e.g. PV feed-in) under total.
  const categoryNodes = new Map<string, DrillNode>();
  const sourceNodes = new Map<number, DrillNode>();
  for (const n of nodes.values()) {
    if (n.kind === 'category' && n.categoryCode) categoryNodes.set(n.categoryCode, n);
    if (n.kind === 'source' && n.sourceId !== null && !sourceNodes.has(n.sourceId)) sourceNodes.set(n.sourceId, n);
  }
  for (const [sourceId, lines] of costLinesBySource) {
    if (attributed.has(sourceId)) continue;
    const src = sourceById.get(sourceId);
    const value = lines.reduce((s, l) => s + l.value, 0);
    const parentSource = src?.parentId != null ? sourceNodes.get(src.parentId) : undefined;
    const parent = parentSource ?? (src?.ghgCategoryCode ? categoryNodes.get(src.ghgCategoryCode) : undefined) ?? root;
    const extra: DrillNode = {
      id: `extra:source:${sourceId}`,
      kind: 'extra',
      labelKey: src?.nameKey ?? `source.${sourceId}`,
      scope: parent.scope,
      categoryCode: parent.categoryCode,
      sourceId,
      sourceCode: src?.code ?? null,
      co2eKg: 0,
      realEur: value,
      shadowEur: 0,
      parentId: parent.id,
      childIds: [],
      euroOnlyChildIds: [],
      emission: null,
      costLines: lines,
      costState: 'own',
    };
    nodes.set(extra.id, extra);
    parent.euroOnlyChildIds.push(extra.id);
    for (let n: DrillNode | undefined = parent; n; n = n.parentId ? nodes.get(n.parentId) : undefined) {
      n.realEur += value;
      n.costState = 'own';
    }
  }

  // Assets: objects of the 3D plant, each with the source nodes it represents.
  for (const asset of SCENE_ASSETS) {
    const parts = findSourceNodes(nodes, root, new Set(asset.sources));
    if (parts.length === 0) continue;
    const a: DrillNode = {
      id: `asset:${asset.anchor}`,
      kind: 'asset',
      labelKey: asset.labelKey,
      scope: null,
      categoryCode: null,
      sourceId: null,
      sourceCode: asset.sources.length === 1 ? asset.sources[0]! : null,
      co2eKg: parts.reduce((s, p) => s + p.co2eKg, 0),
      realEur: parts.reduce((s, p) => s + p.realEur, 0),
      shadowEur: parts.reduce((s, p) => s + p.shadowEur, 0),
      parentId: null,
      childIds: parts.map((p) => p.id),
      euroOnlyChildIds: [],
      emission: null,
      costLines: [],
      costState: combineCostState(parts.map((p) => p.costState)),
    };
    nodes.set(a.id, a);
  }

  return { year: yd.year, method, internalPriceEurPerT: price, nodes, root, emissionRoot, costRoot };
}

/** Top-most source nodes below `from` whose source code is in `codes` (no double counting). */
export function findSourceNodes(nodes: Map<string, DrillNode>, from: DrillNode, codes: Set<string>): DrillNode[] {
  const out: DrillNode[] = [];
  const walk = (n: DrillNode) => {
    if (n.kind === 'source' && n.sourceCode && codes.has(n.sourceCode)) {
      out.push(n);
      return;
    }
    for (const id of n.childIds) walk(nodes.get(id)!);
  };
  walk(from);
  return out;
}

/** Value of a scene object within the subtree of `context` (whole asset if context is the asset itself). */
export function assetValueWithin(
  model: YearModel,
  anchor: string,
  context: DrillNode,
): { co2eKg: number; realEur: number; shadowEur: number; costState: CostState; parts: DrillNode[] } | null {
  const asset = assetByAnchor.get(anchor);
  if (!asset) return null;
  const from = context.kind === 'asset' || context.kind === 'extra' ? model.root : context;
  const parts = findSourceNodes(model.nodes, from, new Set(asset.sources));
  if (parts.length === 0) return null;
  return {
    co2eKg: parts.reduce((s, p) => s + p.co2eKg, 0),
    realEur: parts.reduce((s, p) => s + p.realEur, 0),
    shadowEur: parts.reduce((s, p) => s + p.shadowEur, 0),
    costState: combineCostState(parts.map((p) => p.costState)),
    parts,
  };
}

/** True if the Euro value of a node is a real 0 € (cost data exist) rather than missing data. */
export function hasRealCost(n: Pick<DrillNode, 'costState' | 'realEur'>): boolean {
  return n.costState === 'own' || Math.abs(n.realEur) >= 0.5;
}

export function nodeValue(n: Pick<DrillNode, 'co2eKg' | 'realEur'>, unit: ValueUnit): number {
  return unit === 'co2e' ? n.co2eKg : n.realEur;
}

/** Children to list in the panel: Euro view adds euro-only children, lines are not listed as navigation. */
export function visibleChildren(model: YearModel, node: DrillNode, unit: ValueUnit): DrillNode[] {
  const ids = unit === 'eur' ? [...node.childIds, ...node.euroOnlyChildIds] : node.childIds;
  return ids
    .map((id) => model.nodes.get(id)!)
    .filter((c) => c.kind !== 'line')
    .filter((c) => Math.abs(nodeValue(c, unit)) > 0.5 || (unit === 'eur' && c.shadowEur > 0.5));
}

/** Emission lines (quantity × factor) directly under a node, or of all sources of a leaf. */
export function directLines(model: YearModel, node: DrillNode): DrillNode[] {
  return node.childIds.map((id) => model.nodes.get(id)!).filter((c) => c.kind === 'line');
}

/** Scope of a node, or the single scope of an asset (null if several). */
export function scopeOf(model: YearModel, node: DrillNode): 1 | 2 | 3 | null {
  if (node.scope !== null) return node.scope;
  const scopes = new Set(node.childIds.map((id) => model.nodes.get(id)?.scope ?? null));
  return scopes.size === 1 ? [...scopes][0]! : null;
}

/** Monthly CO2e (kg) of a node: sum over its emission lines. */
export function monthlyCo2e(model: YearModel, node: DrillNode): { month: string; value: number }[] {
  const byMonth = new Map<string, number>();
  const walk = (n: DrillNode) => {
    const line = n.emission?.emissionLine;
    if (line) for (const m of line.months) byMonth.set(m.month, (byMonth.get(m.month) ?? 0) + m.value);
    for (const id of n.childIds) walk(model.nodes.get(id)!);
  };
  walk(node);
  return [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, value]) => ({ month, value }));
}

/** The level of the scene labels for a node: overview, a scope, or that scope's labels. */
export function labelSetFor(model: YearModel, node: DrillNode | null): 'overview' | 'scope1' | 'scope2' | 'scope3' {
  if (!node || node.kind === 'total' || (node.kind === 'extra' && node.scope === null)) return 'overview';
  const scope = scopeOf(model, node);
  if (scope === null) return 'overview';
  return `scope${scope}`;
}

/** Scope with the largest CO2e share below a node (colour of a scene label). */
export function dominantScope(model: YearModel, node: DrillNode): 1 | 2 | 3 | null {
  if (node.scope !== null) return node.scope;
  const byScope = new Map<number, number>();
  for (const id of node.childIds) {
    const c = model.nodes.get(id);
    if (c?.scope) byScope.set(c.scope, (byScope.get(c.scope) ?? 0) + c.co2eKg);
  }
  let best: 1 | 2 | 3 | null = null;
  let max = -Infinity;
  for (const [scope, v] of byScope) if (v > max) [best, max] = [scope as 1 | 2 | 3, v];
  return best;
}
