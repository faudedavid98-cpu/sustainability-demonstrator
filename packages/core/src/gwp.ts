import type { GwpDerivation, GwpValue, RefrigerantComponent } from './model.ts';

/** Global warming potentials of one GWP set (e.g. AR6), incl. refrigerant blends. */
export class GwpTable {
  private readonly values: Map<string, number>;
  private readonly blends: Map<string, RefrigerantComponent[]>;
  readonly gwpSet: string;

  constructor(gwpSet: string, gwpValues: GwpValue[], components: RefrigerantComponent[]) {
    this.gwpSet = gwpSet;
    this.values = new Map(gwpValues.filter((g) => g.gwpSet === gwpSet).map((g) => [g.gas, g.value]));
    this.blends = new Map();
    for (const c of [...components].sort((a, b) => a.component.localeCompare(b.component))) {
      const list = this.blends.get(c.blend) ?? [];
      list.push(c);
      this.blends.set(c.blend, list);
    }
  }

  /**
   * GWP for a factor's gas. Returns null if unknown.
   * - CO2e rows are already weighted by the publisher: GWP 1, basis noted.
   * - CH4 is split into fossil / non fossil (UBA marks the type in gas_detail).
   * - HFC blends (R410A, R32) are derived from their components.
   */
  resolve(gas: string, gasDetail: string | null, gwpBasis: string | null): GwpDerivation | null {
    if (gas === 'CO2e') {
      return {
        gwpSet: gwpBasis ?? 'source',
        gas: 'CO2e',
        value: 1,
        components: null,
        note: gwpBasis && gwpBasis !== this.gwpSet ? 'gwp_basis_differs' : null,
      };
    }
    if (gas === 'CH4') {
      const key = gasDetail === 'non_fossil' || gasDetail === 'biogenic' ? 'CH4_non_fossil' : 'CH4_fossil';
      return this.simple(key);
    }
    if (gas === 'HFC' || gas === 'PFC') {
      if (!gasDetail) return null;
      const blend = this.blends.get(gasDetail);
      if (blend) {
        const components = [];
        let value = 0;
        for (const c of blend) {
          const g = this.values.get(c.component);
          if (g === undefined) return null;
          components.push({ component: c.component, massShare: c.massShare, gwp: g, sourceRef: c.sourceRef });
          value += c.massShare * g;
        }
        return { gwpSet: this.gwpSet, gas: gasDetail, value, components, note: null };
      }
      return this.simple(gasDetail);
    }
    return this.simple(gas);
  }

  private simple(key: string): GwpDerivation | null {
    const value = this.values.get(key);
    if (value === undefined) return null;
    return { gwpSet: this.gwpSet, gas: key, value, components: null, note: null };
  }
}

/** Display name of a gas row, e.g. 'CH4 (fossil)' or 'R410A'. */
export function gasLabel(gas: string, gasDetail: string | null): string {
  if (gas === 'HFC' || gas === 'PFC') return gasDetail ?? gas;
  if (gas === 'CH4' && gasDetail) return `CH4 (${gasDetail})`;
  return gas;
}
