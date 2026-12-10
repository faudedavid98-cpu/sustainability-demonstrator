import type { Unit } from './model.ts';

/** Mass units used for emission results. */
export type MassUnit = 'g' | 'kg' | 't';

const GRAMS_PER_UNIT: Record<MassUnit, number> = {
  g: 1,
  kg: 1_000,
  t: 1_000_000,
};

/** Converts a mass value between g, kg and t. */
export function convertMass(value: number, from: MassUnit, to: MassUnit): number {
  if (!Number.isFinite(value)) {
    throw new RangeError(`convertMass: value must be finite, got ${value}`);
  }
  return (value * GRAMS_PER_UNIT[from]) / GRAMS_PER_UNIT[to];
}

/** Unit conversion with the unit table from the database. */
export class UnitTable {
  private readonly byCode: Map<string, Unit>;

  constructor(units: Unit[]) {
    this.byCode = new Map(units.map((u) => [u.code, u]));
  }

  /** Factor to multiply a value in `from` to get it in `to`; null if dimensions differ. */
  factor(from: string, to: string): number | null {
    if (from === to) return 1;
    const a = this.byCode.get(from);
    const b = this.byCode.get(to);
    if (!a || !b || a.dimension !== b.dimension) return null;
    return a.toBaseFactor / b.toBaseFactor;
  }
}
