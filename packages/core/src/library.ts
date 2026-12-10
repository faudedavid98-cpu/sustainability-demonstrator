// Factor library view (AP17): all published versions of a factor code with
// their CO2e value under the configured GWP set. Read-only, no database.

import { GwpTable, gasLabel } from './gwp.ts';
import { sumCo2e } from './factors.ts';
import type { Boundary, CalculationOutput, EmissionFactor, FactorSet, GwpDerivation, GwpValue, RefrigerantComponent, ResolvedGas, Scope2Method } from './model.ts';
import type { YearTotals } from './scenario.ts';

/** One published version of a factor code: one set, region, year, boundary and method. */
export interface FactorVersion {
  factorSetId: number;
  region: string;
  validYear: number;
  boundary: Boundary;
  scope2Method: Scope2Method | null;
  perUnitCode: string;
  gases: { gas: string; valuePerUnit: number; gwp: number | null; gwpDerivation: GwpDerivation | null; co2ePerUnit: number | null }[];
  /** kg CO2e per unit, null if a GWP is missing. */
  co2ePerUnit: number | null;
  /** GWP basis of the publisher if it gives CO2e and differs from the configured set (e.g. AR5). */
  gwpBasisDiffers: string | null;
  sourceRef: string | null;
  note: string | null;
}

/**
 * All versions of one code, newest set and year first.
 * CO2e uses the same GWP rules as the calculation (gases one by one under `gwpSet`,
 * CO2e values as published with their basis noted).
 */
export function factorVersions(
  code: string,
  factors: EmissionFactor[],
  sets: FactorSet[],
  gwpSet: string,
  gwpValues: GwpValue[],
  components: RefrigerantComponent[],
): FactorVersion[] {
  const gwp = new GwpTable(gwpSet, gwpValues, components);
  const groups = new Map<string, EmissionFactor[]>();
  for (const f of factors) {
    if (f.code !== code) continue;
    const k = `${f.factorSetId}|${f.region}|${f.validYear}|${f.boundary}|${f.scope2Method ?? '-'}`;
    const list = groups.get(k) ?? [];
    list.push(f);
    groups.set(k, list);
  }
  const setOrder = new Map(sets.map((s, i) => [s.id, i]));
  const out: FactorVersion[] = [];
  for (const rows of groups.values()) {
    rows.sort((a, b) => a.id - b.id);
    const first = rows[0]!;
    let complete = true;
    let basis: string | null = null;
    const gases = rows.map((f) => {
      const d = gwp.resolve(f.gas, f.gasDetail, f.gwpBasis);
      if (!d) complete = false;
      if (d?.note === 'gwp_basis_differs') basis = d.gwpSet;
      return {
        gas: gasLabel(f.gas, f.gasDetail),
        valuePerUnit: f.value,
        gwp: d?.value ?? null,
        gwpDerivation: d,
        co2ePerUnit: d ? f.value * d.value : null,
      };
    });
    out.push({
      factorSetId: first.factorSetId,
      region: first.region,
      validYear: first.validYear,
      boundary: first.boundary,
      scope2Method: first.scope2Method,
      perUnitCode: first.perUnitCode,
      gases,
      co2ePerUnit: complete ? sumCo2e(gases.map((g) => ({ valuePerUnit: g.valuePerUnit, gwp: g.gwp! }) as ResolvedGas)) : null,
      gwpBasisDiffers: basis,
      sourceRef: rows.map((r) => r.sourceRef).filter((s): s is string => !!s).join('; ') || null,
      note: first.note,
    });
  }
  const rank = (id: number) => setOrder.get(id) ?? Number.MAX_SAFE_INTEGER;
  return out.sort((a, b) => b.validYear - a.validYear || rank(b.factorSetId) - rank(a.factorSetId) || a.region.localeCompare(b.region));
}

/** CO2e totals of a calculated year (kg), same sums as the stored runs (db readActuals). */
export function yearTotals(output: CalculationOutput): YearTotals {
  const t: YearTotals = { year: output.reportingYear, scope1: 0, scope2Location: 0, scope2Market: 0, scope3: 0 };
  for (const b of output.emissions) {
    if (b.scope === 1) t.scope1 += b.co2eKg;
    else if (b.scope === 3) t.scope3 += b.co2eKg;
    else if (b.scope2Method === 'market') t.scope2Market += b.co2eKg;
    else t.scope2Location += b.co2eKg;
  }
  return t;
}
