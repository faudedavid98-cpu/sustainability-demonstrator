/** Checks for the fixes after the app walkthrough (2026-12-10). */
import { describe, expect, it } from 'vitest';
import { parseAppData } from '../data/appData';
import demoData from '../data/demo-data.json';
import { measureHint } from '../ui/MeasureCards';
import { assetValueWithin, buildYearModel, hasRealCost } from './drill';
import { chem, formatPercent, formatSignedPercent, formatSignedValueText, formatValueText } from './format';
import { LABEL_SETS, assetByAnchor } from './sceneAssets';

const data = parseAppData(demoData);
const model = buildYearModel(data, data.yearData.find((y) => y.year === 2026)!, 'location');

describe('cost state: no "0 €" where cost data are missing', () => {
  it('scope 1 and 2 carry real costs', () => {
    expect(model.nodes.get('scope:1')!.costState).toBe('own');
    expect(model.nodes.get('scope:2')!.costState).toBe('own');
    expect(model.root.costState).toBe('own');
  });
  it('scope 3 carries real purchase costs; commuting has none, energy upstream is paid in scope 1 and 2', () => {
    expect(model.nodes.get('scope:3/category:s3_c01')!.costState).toBe('own');
    expect(model.nodes.get('scope:3/category:s3_c01')!.realEur).toBeGreaterThan(10_000_000);
    expect(model.nodes.get('scope:3/category:s3_c03')!.costState).toBe('elsewhere');
    expect(model.nodes.get('scope:3/category:s3_c07')!.costState).toBe('none');
    expect(hasRealCost(model.nodes.get('scope:3')!)).toBe(true);
  });
  it('scrap is revenue, so waste costs less than disposal alone', () => {
    const waste = model.nodes.get('scope:3/category:s3_c05')!;
    expect(waste.costState).toBe('own');
    expect(waste.realEur).toBeLessThan(0);
  });
  it('paint costs stay in Kat. 1 although its factor is missing; outbound freight is Kat. 9', () => {
    const paint = [...model.nodes.values()].find((n) => n.kind === 'extra' && n.sourceCode === 'paint')!;
    expect(model.nodes.get(paint.parentId!)!.sourceCode).toBe('purchased_goods');
    expect(model.nodes.get('scope:3/category:s3_c01')!.realEur).toBeGreaterThan(17_900_000);
    expect(model.nodes.get('scope:3/category:s3_c09')!.realEur).toBeGreaterThan(400_000);
    const s3 = model.nodes.get('scope:3')!;
    const sumCats = s3.childIds.map((id) => model.nodes.get(id)!).reduce((a, c) => a + c.realEur, 0);
    expect(sumCats).toBeCloseTo(s3.realEur, 3);
    const scopes = model.root.childIds.map((id) => model.nodes.get(id)!).reduce((a, c) => a + c.realEur, 0);
    const extras = model.root.euroOnlyChildIds.map((id) => model.nodes.get(id)!).reduce((a, c) => a + c.realEur, 0);
    expect(scopes + extras).toBeCloseTo(model.root.realEur, 3);
  });
  it('suppliers and the furnace in the scene have real costs', () => {
    expect(hasRealCost(assetValueWithin(model, 'supplier_steel', model.root)!)).toBe(true);
    expect(hasRealCost(assetValueWithin(model, 'hardening_furnace', model.root)!)).toBe(true);
  });
});

describe('display formats', () => {
  it('percent per language with typographic minus', () => {
    expect(formatPercent(0.42, 'de')).toBe('42 %');
    expect(formatPercent(0.42, 'en')).toBe('42%');
    expect(formatSignedPercent(-0.09, 'de')).toBe('−9 %');
  });
  it('signed tonnes: increases get a plus', () => {
    expect(formatSignedValueText(208_000, 'co2e', 'de')).toBe('+208 t');
    expect(formatSignedValueText(-201_000, 'co2e', 'de')).toBe('−201 t');
  });
  it('English millions as €m', () => {
    expect(formatValueText(2_440_000, 'eur', 'en')).toBe('2.44 €m');
  });
  it('chemical formulas with subscripts and minus before numbers', () => {
    expect(chem('-67 t CO2e, kg CO2e/kWh, N2O, CH4, CO2-armer Stahl, PV-Carport')).toBe('−67 t CO₂e, kg CO₂e/kWh, N₂O, CH₄, CO₂-armer Stahl, PV-Carport');
  });
});

describe('measures', () => {
  it('a measure that raises emissions is marked, green power counts only market-based', () => {
    const zero = { scope1: 0, scope2Location: 0, scope2Market: 0, scope3: 0 };
    expect(measureHint({ co2eKg: { ...zero, scope1: -1000, scope2Location: 1200 } }, 'location')).toBe('measure.increase');
    expect(measureHint({ co2eKg: { ...zero, scope2Market: -900 } }, 'location')).toBe('measure.marketOnly');
    expect(measureHint({ co2eKg: { ...zero, scope2Market: -900 } }, 'market')).toBeNull();
  });
});

describe('idle tour labels', () => {
  it('shows only a few main places, all known in the scene', () => {
    expect(LABEL_SETS.attract.length).toBeLessThanOrEqual(7);
    for (const a of LABEL_SETS.attract) expect(assetByAnchor.has(a)).toBe(true);
  });
});
