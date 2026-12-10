import { describe, expect, it } from 'vitest';
import { yearTotals, type FactorAdjustment } from '@sustainability/core';
import { parseAppData } from '../data/appData';
import demoData from '../data/demo-data.json';
import { applyAdjustments, latestYear } from './effectiveData';

const base = parseAppData(demoData);
const year = latestYear(base);
const adj = (value: number, supplierRef: string | null = null): FactorAdjustment => ({
  id: 1_000_001,
  factorCode: 'steel_purchased.cradle_to_gate',
  boundary: 'lifecycle',
  scope2Method: null,
  supplierRef,
  validFromYear: year,
  validToYear: null,
  gas: 'CO2e',
  gasDetail: null,
  value,
  perUnitCode: 't',
  gwpBasis: null,
  reason: 'Test',
  evidence: null,
  createdBy: 'A',
  createdAt: '2026-12-10T15:00:00Z',
  approvedBy: 'B',
  approvedAt: '2026-12-10T15:00:00Z',
});

describe('applyAdjustments', () => {
  it('returns the snapshot unchanged without adjustments', () => {
    expect(applyAdjustments(base, [])).toBe(base);
  });

  it('recalculates only the latest year and keeps earlier years frozen', () => {
    const d = applyAdjustments(base, [adj(500)]);
    for (const y of base.years.slice(0, -1)) expect(d.yearData.find((x) => x.year === y)).toBe(base.yearData.find((x) => x.year === y));
    const before = yearTotals(base.yearData.at(-1)!.output);
    const after = yearTotals(d.yearData.at(-1)!.output);
    expect(after.scope3).toBeLessThan(before.scope3);
    expect(after.scope1).toBeCloseTo(before.scope1, 6);
    expect(d.scenario.actuals.find((a) => a.year === year)!.scope3).toBeCloseTo(after.scope3, 6);
    expect(d.scenario.reference.output.emissions.reduce((s, b) => s + (b.scope === 3 ? b.co2eKg : 0), 0)).toBeCloseTo(after.scope3, 3);
  });

  it('a kiosk adjustment for the supplier wins over the older database one', () => {
    const d = applyAdjustments(base, [adj(400, 'supplier.stahlwerk_nord')]);
    const f = d.yearData.at(-1)!.output.factors.find((x) => x.provenance.adjustment?.id === 1_000_001);
    expect(f?.co2ePerUnit).toBe(400);
    expect(d.yearData.at(-1)!.output.factors.some((x) => x.provenance.adjustment?.id === 1)).toBe(false);
  });

  it('ignores adjustments that start after the latest year', () => {
    const d = applyAdjustments(base, [{ ...adj(1), validFromYear: year + 1 }]);
    expect(yearTotals(d.yearData.at(-1)!.output).scope3).toBeCloseTo(yearTotals(base.yearData.at(-1)!.output).scope3, 6);
  });
});
