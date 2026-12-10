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
  it('purchased goods have no cost data, energy upstream is paid in scope 1 and 2', () => {
    expect(model.nodes.get('scope:3/category:s3_c01')!.costState).toBe('none');
    expect(model.nodes.get('scope:3/category:s3_c03')!.costState).toBe('elsewhere');
    expect(hasRealCost(model.nodes.get('scope:3')!)).toBe(false);
  });
  it('suppliers in the scene have no real costs, the furnace has', () => {
    expect(hasRealCost(assetValueWithin(model, 'supplier_steel', model.root)!)).toBe(false);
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
