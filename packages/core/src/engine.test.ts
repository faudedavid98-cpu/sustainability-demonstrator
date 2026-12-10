import { describe, expect, it } from 'vitest';
import { deriveAssignments, type FactorCode } from './assignments.ts';
import { calculateYear } from './engine.ts';
import type { CalculationOutput, EmissionBucket } from './model.ts';
import { fixture, iso } from './test-fixture.ts';

const kg = (out: CalculationOutput, pred: (b: EmissionBucket) => boolean) => out.emissions.filter(pred).reduce((s, b) => s + b.co2eKg, 0);
const qty = (out: CalculationOutput, pred: (b: EmissionBucket) => boolean) =>
  out.emissions.filter((b) => pred(b) && b.gasKey === out.emissions.find((x) => x.factorKey === b.factorKey)!.gasKey).reduce((s, b) => s + b.quantity, 0);
const cost = (out: CalculationOutput, kind: string) => out.costs.filter((c) => c.costKind === kind).reduce((s, c) => s + c.amountEur, 0);

describe('calculateYear: emissions', () => {
  const out = calculateYear(fixture());

  it('ignores records of other years', () => {
    expect(qty(out, (b) => b.streamId === 1 && b.categoryCode === 's1_stationary')).toBeCloseTo(1000, 9);
  });

  it('allocates the gas main meter to sub-meters plus remainder without double counting', () => {
    const gasCo2e = 0.2 + 0.001 * 29.8;
    expect(kg(out, (b) => b.categoryCode === 's1_stationary')).toBeCloseTo(1000 * gasCo2e, 9);
    expect(kg(out, (b) => b.categoryCode === 's1_stationary' && b.sourceId === 11)).toBeCloseTo(600 * gasCo2e, 9);
    expect(kg(out, (b) => b.categoryCode === 's1_stationary' && b.sourceId === 12)).toBeCloseTo(300 * gasCo2e, 9);
    expect(kg(out, (b) => b.categoryCode === 's1_stationary' && b.sourceId === 10)).toBeCloseTo(100 * gasCo2e, 9);
  });

  it('books the upstream chain as Scope 3 category 3', () => {
    expect(kg(out, (b) => b.categoryCode === 's3_c03' && b.streamId === 1)).toBeCloseTo(1000 * 0.03, 9);
    expect(kg(out, (b) => b.categoryCode === 's3_c03' && b.streamId === 4)).toBeCloseTo(150 * 0.05, 9);
  });

  it('splits grid electricity by consumption share per hour (PV lowers the grid share)', () => {
    // hour 1: 60 of 100 -> 60 kWh grid; hour 2: 100 of 200 consumption -> 25 of 50 kWh grid
    expect(qty(out, (b) => b.scope2Method === 'location' && b.sourceId === 41)).toBeCloseTo(85, 9);
    expect(qty(out, (b) => b.scope2Method === 'location' && b.sourceId === 40)).toBeCloseTo(65, 9);
    expect(kg(out, (b) => b.scope2Method === 'location')).toBeCloseTo(150 * 0.4, 9);
  });

  it('reports Scope 2 market-based: certificates cover 50 %, the rest falls back to location-based', () => {
    expect(kg(out, (b) => b.scope2Method === 'market')).toBeCloseTo(75 * 0.4, 9);
    const keys = new Set(out.emissions.filter((b) => b.scope2Method === 'market').map((b) => b.factorKey));
    expect([...keys].sort()).toEqual(['contract:1', 'fallback:pub:electricity_grid.location:combustion:location:1:DE:2024']);
    expect(out.issues.map((i) => i.code)).toContain('certificates_insufficient');
  });

  it('derives refrigerant blends from components', () => {
    expect(kg(out, (b) => b.categoryCode === 's1_fugitive')).toBeCloseTo(2 * (0.5 * 771 + 0.5 * 3740), 9);
  });

  it('converts units (LPG in kg, factor per t)', () => {
    expect(kg(out, (b) => b.categoryCode === 's1_mobile')).toBeCloseTo(0.5 * 3000, 9);
  });

  it('flags missing factors instead of guessing', () => {
    const input = fixture();
    input.assignments = input.assignments.filter((a) => a.streamId !== 11);
    input.assignments.push({ ...fixture().assignments[7]!, factorCode: 'paint_purchased.cradle_to_gate' });
    const o = calculateYear(input);
    expect(o.issues.find((i) => i.code === 'factor_missing')).toMatchObject({ severity: 'error', params: { code: 'paint_purchased.cradle_to_gate' } });
    expect(kg(o, (b) => b.categoryCode === 's3_c01')).toBe(0);
  });

  it('adds the non-CO2 effect of flights when configured', () => {
    expect(kg(out, (b) => b.categoryCode === 's3_c06')).toBeCloseTo(100, 9);
    const input = fixture();
    input.config.aviationRfiMultiplier = 1.7;
    const o = calculateYear(input);
    expect(kg(o, (b) => b.categoryCode === 's3_c06')).toBeCloseTo(170, 9);
    expect(kg(o, (b) => b.gas === 'RFI')).toBeCloseTo(70, 9);
  });

  it('uses supplier-specific adjustments only for that supplier', () => {
    const input = fixture();
    input.adjustments.push({
      id: 1,
      factorCode: 'steel_purchased.cradle_to_gate',
      boundary: 'lifecycle',
      scope2Method: null,
      supplierRef: 'supplier.green',
      validFromYear: 2025,
      validToYear: null,
      gas: 'CO2e',
      gasDetail: null,
      value: 800,
      perUnitCode: 't',
      gwpBasis: null,
      reason: 'EPD Lieferant',
      evidence: null,
      createdBy: 'David',
      createdAt: '2026-12-10T10:00:00Z',
      approvedBy: 'David',
      approvedAt: '2026-12-10T10:00:00Z',
    });
    expect(kg(calculateYear(input), (b) => b.categoryCode === 's3_c01')).toBeCloseTo(10 * 2000 + 5 * 800, 9);
    expect(kg(out, (b) => b.categoryCode === 's3_c01')).toBeCloseTo(15 * 2000, 9);
  });

  it('pro-rates a record that crosses the year boundary and says so', () => {
    const input = fixture();
    const r = input.records.find((x) => x.streamId === 10)!;
    r.periodEnd = '2026-07-01T22:00:00Z'; // half a year more (roughly)
    const o = calculateYear(input);
    const share = kg(o, (b) => b.categoryCode === 's3_c06') / 100;
    expect(share).toBeGreaterThan(0.6);
    expect(share).toBeLessThan(0.7);
    expect(o.issues.map((i) => i.code)).toContain('period_crosses_year');
  });

  it('is deterministic and independent of record order', () => {
    const a = calculateYear(fixture());
    const input = fixture();
    input.records.reverse();
    const b = calculateYear(input);
    expect(b.emissions).toEqual(a.emissions);
    expect(b.costs).toEqual(a.costs);
  });
});

describe('calculateYear: costs', () => {
  const out = calculateYear(fixture());

  it('prices energy by contract and fuel by unit', () => {
    expect(cost(out, 'energy_work')).toBeCloseTo(150 * 0.2, 9);
    expect(cost(out, 'fuel')).toBeCloseTo(1000 * 0.05 + 0.5 * 1000, 9);
  });

  it('prices scope 3 services by quantity (travel per pkm)', () => {
    const input = fixture();
    input.prices.push({ id: 99, kind: 'travel', activityType: 'business_travel_air', contractId: null, validFrom: iso(2025, 1, 1), validTo: null, valueEur: 0.15, perUnitCode: 'pkm', isScenario: false, sourceNote: null });
    const o = calculateYear(input);
    const pkm = o.costs.filter((c) => c.costKind === 'travel').reduce((a, c) => a + c.basisQuantity, 0);
    expect(pkm).toBeGreaterThan(0);
    expect(cost(o, 'travel')).toBeCloseTo(pkm * 0.15, 9);
  });

  it('charges the capacity price on the yearly peak load', () => {
    expect(cost(out, 'energy_capacity')).toBeCloseTo(100 * 120, 9);
  });

  it('books feed-in as revenue', () => {
    expect(cost(out, 'feed_in')).toBeCloseTo(-30 * 0.06, 9);
  });

  it('charges BEHG on fuel combustion only (not refrigerants, not upstream)', () => {
    const combustionT = (1000 * (0.2 + 0.001 * 29.8) + 1500) / 1000;
    expect(cost(out, 'carbon_behg')).toBeCloseTo(combustionT * 55, 9);
  });

  it('switches to ETS 2 in scenario mode', () => {
    const input = fixture();
    input.config.useScenarioPrices = true;
    const o = calculateYear(input);
    expect(cost(o, 'carbon_behg')).toBe(0);
    expect(cost(o, 'carbon_ets2')).toBeCloseTo(((1000 * (0.2 + 0.001 * 29.8) + 1500) / 1000) * 80, 9);
  });

  it('adds internal carbon price as shadow cost (Scope 2 only once)', () => {
    const totalKg = kg(out, (b) => b.scope !== 2 || b.scope2Method === 'location');
    const shadow = out.costs.filter((c) => c.isShadow);
    expect(shadow.every((c) => c.costKind === 'carbon_internal')).toBe(true);
    expect(shadow.reduce((s, c) => s + c.amountEur, 0)).toBeCloseTo((totalKg / 1000) * 100, 9);
  });
});

describe('deriveAssignments', () => {
  const codes: FactorCode[] = [
    { code: 'diesel.stationary.combustion', activity_type: 'diesel', unit: 'l', boundary: 'combustion', category: 's1_stationary' },
    { code: 'diesel.stationary.upstream', activity_type: 'diesel', unit: 'l', boundary: 'upstream', category: 's3_c03' },
    { code: 'diesel.mobile.combustion', activity_type: 'diesel', unit: 'l', boundary: 'combustion', category: 's1_mobile' },
    { code: 'diesel.mobile.upstream', activity_type: 'diesel', unit: 'l', boundary: 'upstream', category: 's3_c03' },
    { code: 'electricity_grid.location', activity_type: 'electricity_grid', unit: 'kWh', boundary: 'combustion', category: 's2_electricity' },
    { code: 'diesel.funding_bafa', activity_type: 'diesel', unit: 'l', boundary: 'combustion', category: 's1_stationary', purpose: 'funding' },
    { code: 'electricity_grid.funding_bafa_efficiency', activity_type: 'electricity_grid', unit: 'kWh', boundary: 'combustion', category: 's2_electricity', purpose: 'funding' },
  ];
  const f = fixture();
  const sources = [...f.sources, { ...f.sources[0]!, id: 99, code: 'generator', ghgCategoryCode: 's1_stationary', parentId: null }];
  const streams = [
    ...f.streams,
    { ...f.streams[0]!, id: 50, sourceId: 99, code: 'diesel_generator', activityType: 'diesel', unitCode: 'l' },
    { ...f.streams[0]!, id: 51, sourceId: 33, code: 'diesel_fleet', activityType: 'diesel', unitCode: 'l' },
  ];
  const drafts = deriveAssignments(streams, sources, codes, '2022-12-31T23:00:00Z');

  it('picks the diesel family by the source category', () => {
    expect(drafts.filter((d) => d.streamId === 50).map((d) => d.factorCode)).toEqual(['diesel.stationary.combustion', 'diesel.stationary.upstream']);
    expect(drafts.filter((d) => d.streamId === 51).map((d) => d.factorCode)).toEqual(['diesel.mobile.combustion', 'diesel.mobile.upstream']);
  });

  it('never assigns funding factors (BAFA)', () => {
    expect(drafts.some((d) => d.factorCode.includes('funding'))).toBe(false);
  });

  it('books a scope 3 factor in the category of its source (outbound freight = Kat. 9)', () => {
    const freight: FactorCode[] = [
      { code: 'tkm_road.well_to_wheel', activity_type: 'tkm_road', unit: 'tkm', boundary: 'well_to_wheel', category: 's3_c04' },
    ];
    const src = [
      { ...f.sources[0]!, id: 70, code: 'inbound', ghgCategoryCode: 's3_c04', parentId: null },
      { ...f.sources[0]!, id: 74, code: 'outbound', ghgCategoryCode: 's3_c09', parentId: null },
    ];
    const st = [
      { ...f.streams[0]!, id: 60, sourceId: 70, code: 'tkm_in', activityType: 'tkm_road', unitCode: 'tkm' },
      { ...f.streams[0]!, id: 61, sourceId: 74, code: 'tkm_out', activityType: 'tkm_road', unitCode: 'tkm' },
    ];
    const d = deriveAssignments(st, src, freight, '2022-12-31T23:00:00Z');
    expect(d.map((x) => x.resultCategoryCode)).toEqual(['s3_c04', 's3_c09']);
    expect(drafts.find((x) => x.factorCode === 'diesel.stationary.upstream')!.resultCategoryCode).toBe('s3_c03');
  });

  it('marks grid electricity as location-based and skips sub-meters', () => {
    expect(drafts.find((d) => d.streamId === 4)).toMatchObject({ scope2Method: 'location', resultCategoryCode: 's2_electricity' });
    expect(drafts.some((d) => d.streamId === 2 || d.streamId === 6)).toBe(false);
  });
});
