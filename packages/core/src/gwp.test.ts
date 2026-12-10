import { describe, expect, it } from 'vitest';
import { GwpTable, gasLabel } from './gwp.ts';
import { fixture } from './test-fixture.ts';

const f = fixture();
const gwp = new GwpTable('AR6', f.gwpValues, f.refrigerantComponents);

describe('GwpTable', () => {
  it('uses AR6 values', () => {
    expect(gwp.resolve('CO2', null, null)?.value).toBe(1);
    expect(gwp.resolve('CH4', 'fossil', null)?.value).toBe(29.8);
    expect(gwp.resolve('N2O', null, null)?.value).toBe(273);
  });

  it('derives blends from their components and keeps the derivation', () => {
    const r = gwp.resolve('HFC', 'R410A', null)!;
    expect(r.value).toBeCloseTo(0.5 * 771 + 0.5 * 3740, 10);
    expect(r.components?.map((c) => c.component)).toEqual(['HFC-125', 'HFC-32']);
  });

  it('keeps CO2e of the publisher at GWP 1 and marks a different basis', () => {
    const r = gwp.resolve('CO2e', null, 'AR5')!;
    expect(r.value).toBe(1);
    expect(r.note).toBe('gwp_basis_differs');
  });

  it('returns null for unknown gases', () => {
    expect(gwp.resolve('SF6', null, null)).toBeNull();
    expect(gwp.resolve('HFC', 'R999', null)).toBeNull();
  });

  it('labels gases for display', () => {
    expect(gasLabel('HFC', 'R410A')).toBe('R410A');
    expect(gasLabel('CH4', 'fossil')).toBe('CH4 (fossil)');
  });
});
