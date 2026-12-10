import { GwpTable, gasLabel } from './gwp.ts';
import type {
  Boundary,
  EmissionFactor,
  FactorAdjustment,
  FactorProvenance,
  FactorSet,
  Issue,
  ResolvedFactor,
  ResolvedGas,
  Scope2Method,
} from './model.ts';

export interface FactorQuery {
  code: string;
  boundary: Boundary;
  scope2Method: Scope2Method | null;
  region: string;
  year: number;
  supplierRef: string | null;
}

/**
 * Resolves factor codes to concrete factor rows of the pinned factor sets,
 * applying approved manual adjustments. Results are cached per query.
 */
export class FactorResolver {
  private readonly cache = new Map<string, ResolvedFactor | null>();
  private readonly setsById: Map<number, FactorSet>;
  private readonly setRank: Map<number, number>;
  private readonly byCode = new Map<string, EmissionFactor[]>();
  readonly resolved = new Map<string, ResolvedFactor>();
  private readonly adjustments: FactorAdjustment[];
  private readonly gwp: GwpTable;
  private readonly issues: Issue[];

  constructor(sets: FactorSet[], factors: EmissionFactor[], adjustments: FactorAdjustment[], gwp: GwpTable, issues: Issue[]) {
    this.adjustments = adjustments;
    this.gwp = gwp;
    this.issues = issues;
    this.setsById = new Map(sets.map((s) => [s.id, s]));
    this.setRank = new Map(sets.map((s, i) => [s.id, i]));
    for (const f of factors) {
      if (!this.setRank.has(f.factorSetId)) continue; // only pinned sets
      const list = this.byCode.get(f.code) ?? [];
      list.push(f);
      this.byCode.set(f.code, list);
    }
  }

  resolve(q: FactorQuery, context: { streamId: number | null; sourceId: number | null }): ResolvedFactor | null {
    const cacheKey = `${q.code}|${q.boundary}|${q.scope2Method}|${q.region}|${q.year}|${q.supplierRef}`;
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey)!;
    const published = this.published(q, context);
    const adjustment = this.findAdjustment(q);
    let result: ResolvedFactor | null = published;
    if (adjustment) result = this.fromAdjustment(adjustment, q, published, context);
    this.cache.set(cacheKey, result);
    if (result) this.resolved.set(result.key, result);
    return result;
  }

  private findAdjustment(q: FactorQuery): FactorAdjustment | null {
    const matches = this.adjustments.filter(
      (a) =>
        a.factorCode === q.code &&
        a.boundary === q.boundary &&
        (a.scope2Method ?? null) === q.scope2Method &&
        a.validFromYear <= q.year &&
        (a.validToYear === null || a.validToYear >= q.year) &&
        (a.supplierRef === null || a.supplierRef === q.supplierRef),
    );
    if (matches.length === 0) return null;
    // supplier-specific beats general; newer approval beats older; id breaks ties
    matches.sort(
      (a, b) =>
        Number(b.supplierRef !== null) - Number(a.supplierRef !== null) ||
        b.approvedAt.localeCompare(a.approvedAt) ||
        b.id - a.id,
    );
    return matches[0]!;
  }

  private published(q: FactorQuery, context: { streamId: number | null; sourceId: number | null }): ResolvedFactor | null {
    const candidates = (this.byCode.get(q.code) ?? []).filter(
      (f) => f.boundary === q.boundary && (q.scope2Method === null || f.scope2Method === null || f.scope2Method === q.scope2Method),
    );
    if (candidates.length === 0) return null;
    // first pinned set that has the code wins
    const bestRank = Math.min(...candidates.map((f) => this.setRank.get(f.factorSetId)!));
    let rows = candidates.filter((f) => this.setRank.get(f.factorSetId) === bestRank);
    const sameRegion = rows.filter((f) => f.region === q.region);
    if (sameRegion.length > 0) rows = sameRegion;
    else
      this.issues.push({
        code: 'factor_region_fallback',
        severity: 'info',
        ...context,
        params: { code: q.code, wanted: q.region, used: rows[0]!.region },
      });
    const years = [...new Set(rows.map((f) => f.validYear))].sort((a, b) => a - b);
    const notLater = years.filter((y) => y <= q.year);
    const year = notLater.length > 0 ? notLater[notLater.length - 1]! : years[0]!;
    rows = rows.filter((f) => f.validYear === year).sort((a, b) => a.id - b.id);
    if (year !== q.year)
      this.issues.push({ code: 'factor_year_mismatch', severity: 'info', ...context, params: { code: q.code, year: q.year, factorYear: year } });

    const gases: ResolvedGas[] = [];
    for (const f of rows) {
      const g = this.gwp.resolve(f.gas, f.gasDetail, f.gwpBasis);
      if (!g) {
        this.issues.push({ code: 'gwp_missing', severity: 'error', ...context, params: { code: q.code, gas: gasLabel(f.gas, f.gasDetail) } });
        return null;
      }
      if (g.note === 'gwp_basis_differs')
        this.issues.push({ code: 'gwp_basis_ar5', severity: 'info', ...context, params: { code: q.code, basis: g.gwpSet } });
      gases.push({ key: `f${f.id}`, gas: gasLabel(f.gas, f.gasDetail), factorId: f.id, valuePerUnit: f.value, gwp: g.value, gwpDerivation: g });
    }
    const first = rows[0]!;
    const set = this.setsById.get(first.factorSetId)!;
    const provenance: FactorProvenance = {
      kind: 'published',
      factorSetId: set.id,
      publisher: set.publisher,
      title: set.title,
      version: set.version,
      url: set.url,
      license: set.license,
      sourceRef: rows.map((r) => r.sourceRef).filter((s): s is string => !!s).join('; ') || null,
      region: first.region,
      validYear: year,
      note: first.note,
      adjustment: null,
      contract: null,
    };
    return {
      key: `pub:${q.code}:${q.boundary}:${q.scope2Method ?? '-'}:${set.id}:${first.region}:${year}`,
      code: q.code,
      boundary: q.boundary,
      scope2Method: q.scope2Method,
      perUnitCode: first.perUnitCode,
      gases,
      co2ePerUnit: sumCo2e(gases),
      provenance,
    };
  }

  private fromAdjustment(
    a: FactorAdjustment,
    q: FactorQuery,
    original: ResolvedFactor | null,
    context: { streamId: number | null; sourceId: number | null },
  ): ResolvedFactor | null {
    const g = this.gwp.resolve(a.gas, a.gasDetail, a.gwpBasis);
    if (!g) {
      this.issues.push({ code: 'gwp_missing', severity: 'error', ...context, params: { code: q.code, gas: a.gas } });
      return null;
    }
    const gases: ResolvedGas[] = [
      { key: `a${a.id}`, gas: gasLabel(a.gas, a.gasDetail), factorId: null, valuePerUnit: a.value, gwp: g.value, gwpDerivation: g },
    ];
    return {
      key: `adj:${a.id}:${q.scope2Method ?? '-'}`,
      code: q.code,
      boundary: q.boundary,
      scope2Method: q.scope2Method,
      perUnitCode: a.perUnitCode,
      gases,
      co2ePerUnit: sumCo2e(gases),
      provenance: {
        kind: 'adjusted',
        factorSetId: null,
        publisher: null,
        title: null,
        version: null,
        url: null,
        license: null,
        sourceRef: a.evidence,
        region: q.region,
        validYear: q.year,
        note: a.supplierRef ? `supplier:${a.supplierRef}` : null,
        adjustment: {
          id: a.id,
          reason: a.reason,
          evidence: a.evidence,
          createdBy: a.createdBy,
          createdAt: a.createdAt,
          approvedBy: a.approvedBy,
          approvedAt: a.approvedAt,
          originalCo2ePerUnit: original ? original.co2ePerUnit : null,
        },
        contract: null,
      },
    };
  }
}

export function sumCo2e(gases: ResolvedGas[]): number {
  let s = 0;
  for (const g of gases) s += g.valuePerUnit * g.gwp;
  return s;
}
