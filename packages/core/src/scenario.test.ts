import { describe, expect, it } from 'vitest';
import { calculateYear } from './engine.ts';
import type { CalculationOutput, EmissionFactor, FactorAdjustment } from './model.ts';
import { calculateScenario, type Measure, type ScenarioInput, type YearTotals } from './scenario.ts';
import { explainMeasure, explainScenarioYear, explainTargetPoint, renderScenarioExplanation, type ScenarioExplanation } from './scenario-explain.ts';
import { fixture } from './test-fixture.ts';

const GAS = 0.2 + 0.001 * 29.8; // kg CO2e per kWh gas (fixture)

const greenSteel: FactorAdjustment = {
  id: 1,
  factorCode: 'steel_purchased.cradle_to_gate',
  boundary: 'lifecycle',
  scope2Method: null,
  supplierRef: 'supplier.green',
  validFromYear: 2025,
  validToYear: null,
  gas: 'CO2e',
  gasDetail: null,
  value: 500,
  perUnitCode: 't',
  gwpBasis: null,
  reason: 'EPD green steel',
  evidence: null,
  createdBy: 'Test',
  createdAt: '2026-12-10T10:00:00Z',
  approvedBy: 'Test',
  approvedAt: '2026-12-10T10:05:00Z',
};

function totals(out: CalculationOutput): YearTotals {
  const t = { year: out.reportingYear, scope1: 0, scope2Location: 0, scope2Market: 0, scope3: 0 };
  for (const b of out.emissions) {
    if (b.scope === 1) t.scope1 += b.co2eKg;
    else if (b.scope === 3) t.scope3 += b.co2eKg;
    else if (b.scope2Method === 'market') t.scope2Market += b.co2eKg;
    else t.scope2Location += b.co2eKg;
  }
  return t;
}

const fundingFactors: EmissionFactor[] = [
  { id: 900, factorSetId: 9, code: 'natural_gas.funding_bafa', activityType: 'natural_gas', region: 'DE', validYear: 2026, gas: 'CO2', gasDetail: null, value: 0.201, perUnitCode: 'kWh', boundary: 'combustion', scope2Method: null, gwpBasis: null, sourceRef: 'BAFA', note: null },
  { id: 901, factorSetId: 9, code: 'electricity_grid.funding_bafa_efficiency', activityType: 'electricity_grid', region: 'DE', validYear: 2026, gas: 'CO2', gasDetail: null, value: 0.435, perUnitCode: 'kWh', boundary: 'combustion', scope2Method: null, gwpBasis: null, sourceRef: 'BAFA', note: null },
  { id: 902, factorSetId: 9, code: 'electricity_grid.funding_bafa_additional', activityType: 'electricity_grid', region: 'DE', validYear: 2026, gas: 'CO2', gasDetail: null, value: 0.107, perUnitCode: 'kWh', boundary: 'combustion', scope2Method: null, gwpBasis: null, sourceRef: 'BAFA', note: null },
];

const measures: Measure[] = [
  { id: 1, nameKey: 'measure.furnace', sourceCode: 'furnace', startYear: 2026, capexEur: 100, opexEurPerYear: 5, lifetimeYears: 10, implemented: false, effects: [{ streamCode: 'gas_furnace', change: { kind: 'relative', pct: -50 } }] },
  { id: 2, nameKey: 'measure.more_power', sourceCode: 'machining', startYear: 2027, capexEur: 0, opexEurPerYear: 0, lifetimeYears: 1, implemented: false, effects: [{ streamCode: 'el_grid', change: { kind: 'absolute', quantity: 0.1, unitCode: 'MWh' }, sourceCode: 'machining' }] },
  { id: 3, nameKey: 'measure.green_steel', sourceCode: 'steel', startYear: 2026, capexEur: 0, opexEurPerYear: 50, lifetimeYears: 1, implemented: false, effects: [{ streamCode: 'purchase_steel', change: { kind: 'supplier_share', supplierRef: 'supplier.green', share: 0.6 } }] },
  { id: 4, nameKey: 'measure.done', sourceCode: 'heating', startYear: 2024, capexEur: 999, opexEurPerYear: 7, lifetimeYears: 20, implemented: true, effects: [{ streamCode: 'gas_heating', change: { kind: 'absolute', quantity: -200, unitCode: 'kWh' } }] },
  { id: 6, nameKey: 'measure.green', sourceCode: 'electricity', startYear: 2025, capexEur: 0, opexEurPerYear: 3, lifetimeYears: 1, implemented: true, effects: [{ streamCode: 'el_grid', change: { kind: 'market_factor', withKgPerKwh: 0.1, withoutKgPerKwh: 0.5 } }] },
  { id: 5, nameKey: 'measure.off', sourceCode: 'furnace', startYear: 2026, capexEur: 1, opexEurPerYear: 0, lifetimeYears: 1, implemented: false, effects: [{ streamCode: 'gas_heating', change: { kind: 'relative', pct: -100 } }] },
];

function scenarioInput(over: Partial<ScenarioInput['settings']> = {}): ScenarioInput {
  const input = fixture();
  input.adjustments = [greenSteel];
  const output = calculateYear(input);
  const ref = totals(output);
  return {
    reference: { input, output },
    actuals: [{ year: 2023, scope1: 1000, scope2Location: 200, scope2Market: 100, scope3: 20000 }, ref],
    targets: [
      { id: 1, nameKey: 'target.s12', scopes: [1, 2], baseYear: 2023, targetYear: 2027, reductionPct: 40, scope2Method: 'location' },
      { id: 2, nameKey: 'target.s3', scopes: [3], baseYear: 2023, targetYear: 2027, reductionPct: 10, scope2Method: 'location' },
    ],
    measures,
    endYear: 2027,
    settings: { enabledMeasureIds: [1, 2, 3, 4, 6], carbonPriceEurPerT: 100, gridLocationKgPerKwhEnd: null, internalCarbonPriceEurPerT: null, ...over },
    fundingFactors,
    fundingConversions: [{ activityType: 'natural_gas', fromUnit: 'kWh', kwhHiPerUnit: 0.903, sourceRef: 'EBeV 2030' }],
  };
}

const sumChildren = (e: ScenarioExplanation) => e.children.reduce((s, c) => s + c.value, 0);

describe('calculateScenario', () => {
  const si = scenarioInput();
  const out = calculateScenario(si);
  const ref = si.actuals[1]!;
  const y2026 = out.years.find((y) => y.year === 2026)!;
  const y2027 = out.years.find((y) => y.year === 2027)!;

  it('keeps actual years and projects the following years', () => {
    expect(out.referenceYear).toBe(2025);
    expect(out.years.map((y) => `${y.year}:${y.kind}`)).toEqual(['2023:actual', '2025:actual', '2026:projected', '2027:projected']);
    expect(y2026.activeMeasureIds).toEqual([1, 3]);
    expect(y2027.activeMeasureIds).toEqual([1, 2, 3]);
  });

  it('applies a relative change with the reference factors of the sub-meter (Scope 1 and upstream)', () => {
    // furnace 600 kWh in the reference, -50 % = -300 kWh
    expect(y2026.totals.scope1).toBeCloseTo(ref.scope1 - 300 * GAS, 9);
    const m = out.measures.find((x) => x.measureId === 1)!;
    expect(m.co2eKg.scope1).toBeCloseTo(-300 * GAS, 9);
    expect(m.co2eKg.scope3).toBeCloseTo(-300 * 0.03, 9);
  });

  it('applies an absolute change with unit conversion (MWh -> kWh) on location and market basis', () => {
    expect(y2027.totals.scope2Location - y2026.totals.scope2Location).toBeCloseTo(100 * 0.4, 9);
    // market-based: average of the reference (30 kg on 150 kWh)
    expect(y2027.totals.scope2Market - y2026.totals.scope2Market).toBeCloseTo(100 * 0.2, 9);
  });

  it('moves quantity to the supplier with the adjusted factor', () => {
    // 15 t steel, 5 t green -> 60 % = 9 t: +4 t × 500 kg, −4 t × 2000 kg
    const m = out.measures.find((x) => x.measureId === 3)!;
    expect(m.co2eKg.scope3).toBeCloseTo(4 * 500 - 4 * 2000, 9);
  });

  it('ignores switched-off planned measures', () => {
    expect(out.measures.find((x) => x.measureId === 5)!.enabled).toBe(false);
    expect(y2027.activeMeasureIds).not.toContain(5);
  });

  it('implemented measures stay in the actuals but show their saving in the calculator', () => {
    expect(y2026.removedMeasureIds).toEqual([]);
    const m4 = out.measures.find((x) => x.measureId === 4)!;
    expect(m4.co2eKg.scope1).toBeCloseTo(-200 * GAS, 9);
    expect(m4.evaluationYear).toBe(2026);
  });

  it('switching an implemented measure off takes its change out ("what if we had not done it?")', () => {
    const off = calculateScenario(scenarioInput({ enabledMeasureIds: [1, 2, 3] }));
    const off26 = off.years.find((y) => y.year === 2026)!;
    expect(off26.removedMeasureIds).toEqual([4, 6]);
    expect(off26.totals.scope1 - y2026.totals.scope1).toBeCloseTo(200 * GAS, 9);
    // market factor: 150 kWh × (0.5 − 0.1)
    expect(off26.totals.scope2Market - y2026.totals.scope2Market).toBeCloseTo(150 * 0.4, 9);
    expect(off26.totals.scope2Location).toBeCloseTo(y2026.totals.scope2Location, 9);
    expect(off26.costs!.opexEur - y2026.costs!.opexEur).toBeCloseTo(-10, 9);
    expect(off.years.find((y) => y.year === 2025)!.totals).toEqual(out.years.find((y) => y.year === 2025)!.totals);
  });

  it('prices energy and carbon: fuel × price, combustion CO2e × carbon price, opex', () => {
    const m = out.measures.find((x) => x.measureId === 1)!;
    expect(m.energyCostEur).toBeCloseTo(-300 * 0.05, 9);
    expect(m.carbonCostEur).toBeCloseTo(((-300 * GAS) / 1000) * 100, 9);
    expect(m.annualCostDeltaEur).toBeCloseTo(-15 + ((-300 * GAS) / 1000) * 100 + 5, 9);
    expect(m.paybackYears).toBeCloseTo(100 / -m.annualCostDeltaEur, 9);
    expect(y2026.costs!.carbonPriceEurPerT).toBe(100);
    expect(y2026.costs!.capexEur).toBe(100);
    expect(y2027.costs!.capexEur).toBe(0);
  });

  it('computes the abatement cost per tonne', () => {
    const m = out.measures.find((x) => x.measureId === 1)!;
    const reductionT = (300 * GAS + 300 * 0.03) / 1000;
    expect(m.abatementCostEurPerT).toBeCloseTo((100 / 10 + m.annualCostDeltaEur) / reductionT, 9);
  });

  it('computes the BAFA funding saving only in the calculator (gas on net calorific value)', () => {
    expect(out.measures.find((x) => x.measureId === 1)!.fundingCo2SavingKg).toBeCloseTo(300 * 0.903 * 0.201, 9);
    // additional electricity counts with the BAFA "additional" factor as an increase
    expect(out.measures.find((x) => x.measureId === 2)!.fundingCo2SavingKg).toBeCloseTo(-100 * 0.107, 9);
  });

  it('builds a linear target path and the gap in the target year', () => {
    const tg = out.targets.find((t) => t.targetId === 1)!;
    expect(tg.baseKg).toBe(1200);
    expect(tg.targetKg).toBeCloseTo(720, 9);
    expect(tg.path.find((p) => p.year === 2025)!.targetKg).toBeCloseTo(1200 - 480 * 0.5, 9);
    expect(tg.path.find((p) => p.year === 2024)!.valueKg).toBeNull();
    expect(tg.valueAtTargetYearKg).toBeCloseTo(y2027.totals.scope1 + y2027.totals.scope2Location, 9);
    expect(tg.gapKg).toBeCloseTo(tg.valueAtTargetYearKg! - 720, 9);
  });

  it('is deterministic', () => {
    expect(calculateScenario(scenarioInput())).toEqual(out);
  });
});

describe('grid assumption and carbon price', () => {
  it('scales location-based grid emissions linearly to the end-year value', () => {
    const base = calculateScenario(scenarioInput());
    const green = calculateScenario(scenarioInput({ gridLocationKgPerKwhEnd: 0.2 }));
    expect(base.referenceGridKgPerKwh).toBeCloseTo(0.4, 9);
    const b26 = base.years.find((y) => y.year === 2026)!;
    const g26 = green.years.find((y) => y.year === 2026)!;
    // 2026 is halfway (2025 -> 2027): 0.3 kg/kWh = ratio 0.75 on 150 kWh
    expect(g26.totals.scope2Location - b26.totals.scope2Location).toBeCloseTo(150 * 0.4 * -0.25, 9);
    expect(g26.gridAssumptionKg).toBeCloseTo(-15, 9);
    expect(g26.totals.scope2Market).toBeCloseTo(b26.totals.scope2Market, 9);
  });

  it('uses the price table when no carbon price is set (ETS 2 scenario price)', () => {
    const out = calculateScenario(scenarioInput({ carbonPriceEurPerT: null }));
    expect(out.years.find((y) => y.year === 2026)!.costs!.carbonPriceEurPerT).toBe(80);
  });
});

describe('scenario derivations (info button)', () => {
  const out = calculateScenario(scenarioInput({ gridLocationKgPerKwhEnd: 0.2, enabledMeasureIds: [1, 2, 3] }));

  it('a scenario year is the reference year plus measures plus grid assumption, without remainder', () => {
    for (const scopes of [[1, 2], [3], [1, 2, 3]] as (1 | 2 | 3)[][]) {
      const e = explainScenarioYear(out, 2027, scopes);
      expect(sumChildren(e)).toBeCloseTo(e.value, 9);
      expect(e.children[0]!.id).toBe('actual:2025');
    }
    const market = explainScenarioYear(out, 2027, [2], 'market');
    expect(sumChildren(market)).toBeCloseTo(market.value, 9);
    const without = explainScenarioYear(out, 2027, [1, 2, 3]).children.find((c) => c.id === 'without:4')!;
    expect(without.value).toBeCloseTo(200 * GAS + 200 * 0.03, 9);
    expect(renderScenarioExplanation(without, 'de')[0]).toMatch(/^Ohne: /);
  });

  it('measure nodes unfold to Δ quantity × factor lines', () => {
    const e = explainScenarioYear(out, 2027, [1, 2]);
    const m = e.children.find((c) => c.id === 'measure:1')!;
    expect(sumChildren(m)).toBeCloseTo(m.value, 9);
    const l = m.children[0]!.line!;
    expect(l.quantity).toBeCloseTo(-300, 9);
    expect(l.co2eKg).toBeCloseTo(l.quantity * l.co2ePerUnit, 9);
    expect(renderScenarioExplanation(m.children[0]!, 'de')[0]).toContain('-300 kWh');
  });

  it('explains a target value and the measure calculator', () => {
    const t = explainTargetPoint(out, 1, 2026);
    expect(t.value).toBeCloseTo(1200 - 480 * 0.75, 9);
    expect(renderScenarioExplanation(t, 'de')[0]).toContain('40 %');
    const m = explainMeasure(calculateScenario(scenarioInput()), 1);
    const co2 = m.children.find((c) => c.id === 'measure:1/co2e')!;
    const cost = m.children.find((c) => c.id === 'measure:1/costs')!;
    expect(sumChildren(co2)).toBeCloseTo(co2.value, 9);
    expect(sumChildren(cost)).toBeCloseTo(cost.value, 9);
    expect(m.children.map((c) => c.kind)).toEqual(['measure_result', 'measure_result', 'payback', 'abatement', 'funding']);
    expect(renderScenarioExplanation(m.children[2]!, 'en')[0]).toMatch(/^Payback/);
  });
});
