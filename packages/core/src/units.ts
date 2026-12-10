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
