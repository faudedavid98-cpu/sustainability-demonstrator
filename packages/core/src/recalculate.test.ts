import { describe, expect, it } from 'vitest';
import { calculateYear, recalculateFactors } from './engine.ts';
import type { CalculationInput, CalculationOutput, FactorAdjustment } from './model.ts';
import { fixture } from './test-fixture.ts';

/** Rounds every number to 9 significant digits (summation order may differ). */
function norm(v: unknown): unknown {
  if (typeof v === 'number') return v === 0 ? 0 : Number(v.toPrecision(9));
  if (Array.isArray(v)) return v.map(norm);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, norm(x)]));
  return v;
}
const issueSet = (o: CalculationOutput) => o.issues.map((i) => JSON.stringify(i)).sort();

function expectSame(actual: CalculationOutput, expected: CalculationOutput) {
  expect(norm(actual.emissions)).toEqual(norm(expected.emissions));
  expect(norm(actual.costs)).toEqual(norm(expected.costs));
  expect(norm(actual.factors)).toEqual(norm(expected.factors));
  expect(issueSet(actual)).toEqual(issueSet(expected));
}

let nextId = 100;
function adj(code: string, boundary: FactorAdjustment['boundary'], value: number, unit: string, extra: Partial<FactorAdjustment> = {}): FactorAdjustment {
  return {
    id: nextId++,
    factorCode: code,
    boundary,
    scope2Method: null,
    supplierRef: null,
    validFromYear: 2025,
    validToYear: null,
    gas: 'CO2e',
    gasDetail: null,
    value,
    perUnitCode: unit,
    gwpBasis: null,
    reason: 'Test',
    evidence: null,
    createdBy: 'A',
    createdAt: '2026-12-10T10:00:00Z',
    approvedBy: 'B',
    approvedAt: '2026-12-10T10:00:00Z',
    ...extra,
  };
}

function withAdjustments(base: CalculationInput, list: FactorAdjustment[]): CalculationInput {
  return { ...base, adjustments: [...base.adjustments, ...list] };
}

describe('recalculateFactors', () => {
  const base = fixture();
  base.config.aviationRfiMultiplier = 1.7;
  const before = calculateYear(base);

  it('reproduces the original result without changes', () => {
    expectSame(recalculateFactors(base, before), before);
  });

  it('applies a supplier-specific adjustment like a full calculation', () => {
    const input = withAdjustments(base, [adj('steel_purchased.cradle_to_gate', 'lifecycle', 800, 't', { supplierRef: 'supplier.green' })]);
    const after = recalculateFactors(input, before);
    expectSame(after, calculateYear(input));
    expect(after.factors.some((f) => f.provenance.kind === 'adjusted')).toBe(true);
  });

  it('applies a fuel adjustment incl. carbon prices', () => {
    const input = withAdjustments(base, [adj('natural_gas.combustion', 'combustion', 0.15, 'kWh')]);
    const after = recalculateFactors(input, before);
    expectSame(after, calculateYear(input));
    const behg = (o: CalculationOutput) => o.costs.filter((c) => c.costKind === 'carbon_behg').reduce((s, c) => s + c.amountEur, 0);
    expect(behg(after)).not.toBeCloseTo(behg(before), 3);
  });

  it('applies a grid electricity adjustment to location-based and the market fallback', () => {
    const input = withAdjustments(base, [adj('electricity_grid.location', 'combustion', 0.3, 'kWh', { scope2Method: 'location' })]);
    expectSame(recalculateFactors(input, before), calculateYear(input));
  });

  it('applies a flight adjustment with RFI on top', () => {
    const input = withAdjustments(base, [adj('business_travel_air.well_to_wheel', 'well_to_wheel', 0.2, 'pkm', { gas: 'CO2' })]);
    expectSame(recalculateFactors(input, before), calculateYear(input));
  });

  it('falls back to the published factor when an adjustment is withdrawn', () => {
    const withAdj = withAdjustments(base, [adj('steel_purchased.cradle_to_gate', 'lifecycle', 800, 't')]);
    const adjusted = calculateYear(withAdj);
    expectSame(recalculateFactors(base, adjusted), before);
  });

  it('ignores adjustments that start after the year', () => {
    const input = withAdjustments(base, [adj('steel_purchased.cradle_to_gate', 'lifecycle', 800, 't', { validFromYear: 2030 })]);
    expectSame(recalculateFactors(input, before), before);
  });

  it('refuses a result of another year', () => {
    expect(() => recalculateFactors({ ...base, reportingYear: base.reportingYear + 1 }, before)).toThrow();
  });
});
