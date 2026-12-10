import type { Boundary, DataStream, EmissionSource, FactorAssignment, Scope2Method } from './model.ts';

/** Entry of data/factors/codes.json. */
export interface FactorCode {
  code: string;
  activity_type: string;
  unit: string;
  boundary: Boundary;
  category: string;
  /** 'funding' (e.g. BAFA) is never used in the inventory. */
  purpose?: string;
}

export type AssignmentDraft = Omit<FactorAssignment, 'id'>;

/**
 * Default factor assignments for streams, derived from the stable factor codes.
 *
 * Rule: candidates are all codes of the stream's activity type. If there are
 * several families (e.g. diesel.stationary.* and diesel.mobile.*), the family
 * whose main code (non-upstream) has the source's category wins. All codes of
 * that family are assigned, so the upstream chain (Scope 3 cat. 3) comes along.
 * Funding factors (BAFA, purpose 'funding') are never assigned.
 * Sub-meters (part of another stream) get no assignment: their parent carries
 * the factor and the core allocates it.
 */
export function deriveAssignments(
  streams: DataStream[],
  sources: EmissionSource[],
  codes: FactorCode[],
  validFrom: string,
): AssignmentDraft[] {
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const out: AssignmentDraft[] = [];
  for (const stream of [...streams].sort((a, b) => a.id - b.id)) {
    if (stream.partOfStreamId !== null) continue;
    const candidates = codes.filter((c) => c.activity_type === stream.activityType && (c.purpose ?? 'inventory') === 'inventory');
    if (candidates.length === 0) continue;
    const family = (code: string) => code.slice(0, code.lastIndexOf('.'));
    const families = [...new Set(candidates.map((c) => family(c.code)))];
    let chosen = families;
    if (families.length > 1) {
      const category = sourceById.get(stream.sourceId)?.ghgCategoryCode ?? null;
      chosen = families.filter((f) =>
        candidates.some((c) => family(c.code) === f && c.boundary !== 'upstream' && c.category === category),
      );
      if (chosen.length !== 1) continue; // ambiguous: needs a manual assignment
    }
    const sourceCategory = sourceById.get(stream.sourceId)?.ghgCategoryCode ?? null;
    for (const c of candidates.filter((c) => chosen.includes(family(c.code)))) {
      const scope2Method: Scope2Method | null = c.category.startsWith('s2_') ? 'location' : null;
      // A Scope 3 factor counts in the category of its source: the same road
      // freight factor is Kat. 4 for inbound and Kat. 9 for outbound transport.
      // Upstream parts (Kat. 3) keep the factor's category.
      const resultCategoryCode =
        c.category.startsWith('s3_') && c.boundary !== 'upstream' && sourceCategory?.startsWith('s3_') ? sourceCategory : c.category;
      out.push({
        streamId: stream.id,
        factorCode: c.code,
        boundary: c.boundary,
        resultCategoryCode,
        scope2Method,
        validFrom,
        validTo: null,
      });
    }
  }
  return out;
}
