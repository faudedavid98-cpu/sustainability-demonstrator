import { describe, expect, it } from 'vitest';
import { calculateYear } from './engine.ts';
import { factorVersions, yearTotals } from './library.ts';
import { fixture } from './test-fixture.ts';

describe('factorVersions', () => {
  const input = fixture();

  it('lists every set that publishes the code, with CO2e under the configured GWP set', () => {
    const v = factorVersions('natural_gas.combustion', input.factors, input.factorSets, 'AR6', input.gwpValues, input.refrigerantComponents);
    expect(v.length).toBeGreaterThanOrEqual(1);
    const first = v.find((x) => x.gases.length === 2)!;
    expect(first.co2ePerUnit).toBeCloseTo(0.2 + 0.001 * 29.8, 9);
    expect(first.gases.map((g) => g.gas)).toEqual(['CO2', 'CH4 (fossil)']);
  });

  it('returns nothing for an unknown code', () => {
    expect(factorVersions('nope', input.factors, input.factorSets, 'AR6', input.gwpValues, input.refrigerantComponents)).toEqual([]);
  });

  it('derives blend GWPs for refrigerants', () => {
    const v = factorVersions('refrigerant_r410a.leakage', input.factors, input.factorSets, 'AR6', input.gwpValues, input.refrigerantComponents);
    expect(v.length).toBe(1);
    expect(v[0]!.gases[0]!.gwpDerivation?.components?.length).toBe(2);
  });
});

describe('yearTotals', () => {
  it('sums scopes and both Scope-2 methods', () => {
    const out = calculateYear(fixture());
    const t = yearTotals(out);
    const sum = out.emissions.reduce((s, b) => s + b.co2eKg, 0);
    expect(t.scope1 + t.scope2Location + t.scope2Market + t.scope3).toBeCloseTo(sum, 9);
    expect(t.scope2Location).toBeCloseTo(150 * 0.4, 9);
  });
});
