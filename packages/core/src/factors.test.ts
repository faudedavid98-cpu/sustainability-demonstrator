import { describe, expect, it } from 'vitest';
import { FactorResolver } from './factors.ts';
import { GwpTable } from './gwp.ts';
import type { FactorAdjustment, Issue } from './model.ts';
import { fixture } from './test-fixture.ts';

function resolver(adjustments: FactorAdjustment[] = []) {
  const f = fixture();
  const issues: Issue[] = [];
  const r = new FactorResolver(f.factorSets, f.factors, adjustments, new GwpTable('AR6', f.gwpValues, f.refrigerantComponents), issues);
  return { r, issues };
}
const ctx = { streamId: null, sourceId: null };
const q = { boundary: 'combustion' as const, scope2Method: null, region: 'DE', year: 2025, supplierRef: null };

const adjustment = (over: Partial<FactorAdjustment>): FactorAdjustment => ({
  id: 1,
  factorCode: 'steel_purchased.cradle_to_gate',
  boundary: 'lifecycle',
  scope2Method: null,
  supplierRef: null,
  validFromYear: 2025,
  validToYear: null,
  gas: 'CO2e',
  gasDetail: null,
  value: 1500,
  perUnitCode: 't',
  gwpBasis: null,
  reason: 'Umwelt-Produktdeklaration des Lieferanten',
  evidence: 'EPD-123',
  createdBy: 'David',
  createdAt: '2026-12-10T10:00:00Z',
  approvedBy: 'David',
  approvedAt: '2026-12-10T10:05:00Z',
  ...over,
});

describe('FactorResolver', () => {
  it('sums gases with GWP and takes the first pinned set', () => {
    const { r } = resolver();
    const f = r.resolve({ ...q, code: 'natural_gas.combustion' }, ctx)!;
    expect(f.gases.map((g) => g.gas)).toEqual(['CO2', 'CH4 (fossil)']);
    expect(f.co2ePerUnit).toBeCloseTo(0.2 + 0.001 * 29.8, 12);
    expect(f.provenance).toMatchObject({ kind: 'published', publisher: 'UBA', version: '2.1', validYear: 2024 });
  });

  it('notes an older factor year and a foreign region', () => {
    const { r, issues } = resolver();
    r.resolve({ ...q, code: 'natural_gas.combustion' }, ctx);
    r.resolve({ ...q, code: 'steel_purchased.cradle_to_gate', boundary: 'lifecycle' }, ctx);
    const codes = issues.map((i) => i.code);
    expect(codes).toContain('factor_year_mismatch');
    expect(codes).toContain('factor_region_fallback');
    expect(codes).toContain('gwp_basis_ar5');
  });

  it('returns null for unknown codes', () => {
    expect(resolver().r.resolve({ ...q, code: 'paint_purchased.cradle_to_gate' }, ctx)).toBeNull();
  });

  it('applies an approved adjustment and keeps the original value visible', () => {
    const { r } = resolver([adjustment({})]);
    const f = r.resolve({ ...q, code: 'steel_purchased.cradle_to_gate', boundary: 'lifecycle' }, ctx)!;
    expect(f.co2ePerUnit).toBe(1500);
    expect(f.provenance.kind).toBe('adjusted');
    expect(f.provenance.adjustment).toMatchObject({ reason: 'Umwelt-Produktdeklaration des Lieferanten', originalCo2ePerUnit: 2000 });
  });

  it('ignores adjustments outside their years', () => {
    const { r } = resolver([adjustment({ validFromYear: 2026 })]);
    expect(r.resolve({ ...q, code: 'steel_purchased.cradle_to_gate', boundary: 'lifecycle' }, ctx)!.co2ePerUnit).toBe(2000);
  });

  it('prefers a supplier-specific adjustment for that supplier only', () => {
    const { r } = resolver([adjustment({ id: 1, value: 1800 }), adjustment({ id: 2, value: 700, supplierRef: 'supplier.green' })]);
    const base = { ...q, code: 'steel_purchased.cradle_to_gate', boundary: 'lifecycle' as const };
    expect(r.resolve({ ...base, supplierRef: 'supplier.green' }, ctx)!.co2ePerUnit).toBe(700);
    expect(r.resolve({ ...base, supplierRef: 'supplier.market' }, ctx)!.co2ePerUnit).toBe(1800);
  });
});
