import { describe, expect, it } from 'vitest';
import { calculateYear } from './engine.ts';
import { explainCosts, explainEmissions, findExplanation, type Explanation } from './explain.ts';
import { renderExplanation } from './render.ts';
import { fixture } from './test-fixture.ts';

const input = fixture();
input.config.aviationRfiMultiplier = 1.7;
const out = calculateYear(input);

function leaves(e: Explanation): Explanation[] {
  return e.children.length === 0 ? [e] : e.children.flatMap(leaves);
}
function checkSums(e: Explanation): void {
  if (e.children.length === 0) return;
  expect(e.value).toBeCloseTo(e.children.reduce((s, c) => s + c.value, 0), 9);
  e.children.forEach(checkSums);
}

describe('explainEmissions', () => {
  const tree = explainEmissions(input, out);

  it('total equals the sum of all buckets (Scope 2 location-based)', () => {
    const expected = out.emissions.filter((b) => b.scope !== 2 || b.scope2Method === 'location').reduce((s, b) => s + b.co2eKg, 0);
    expect(tree.value).toBeCloseTo(expected, 9);
  });

  it('every node is the sum of its children', () => checkSums(tree));

  it('every line is quantity × factor', () => {
    for (const leaf of leaves(tree)) {
      const l = leaf.emissionLine;
      if (!l) continue;
      expect(leaf.value).toBeCloseTo(l.quantityInFactorUnit * l.co2ePerUnit, 6);
      expect(l.gases.reduce((s, g) => s + g.co2eKg, 0)).toBeCloseTo(leaf.value, 9);
    }
  });

  it('nests sub-meters under their grouping source and shows allocation shares', () => {
    const furnace = leaves(tree).find((l) => l.emissionLine?.allocation?.subStreamCode === 'gas_furnace')!;
    expect(furnace.id).toContain('source:10/source:11');
    expect(furnace.emissionLine!.allocation).toMatchObject({ kind: 'sub_meter', parentQuantity: 1000 });
    expect(furnace.emissionLine!.quantity).toBeCloseTo(600, 9);
    expect(furnace.emissionLine!.quality.measured).toBeCloseTo(600, 9);
  });

  it('switches Scope 2 to market-based on request', () => {
    const market = explainEmissions(input, out, { scope2Method: 'market', scopes: [2] });
    expect(market.value).toBeCloseTo(30, 9);
    const fallback = leaves(market).find((l) => l.emissionLine?.factor.provenance.kind === 'fallback');
    expect(fallback).toBeDefined();
  });

  it('can be found by id for the info button', () => {
    expect(findExplanation(tree, 'scope:1/category:s1_fugitive')?.value).toBeCloseTo(4511, 9);
  });

  it('renders the calculation in German with source and GWP', () => {
    const fugitive = leaves(findExplanation(tree, 'scope:1/category:s1_fugitive')!)[0]!;
    const text = renderExplanation(fugitive, 'de').join('\n');
    expect(text).toContain('Menge: 2 kg');
    expect(text).toContain('Quelle: custom refrigerants-1');
    expect(text).toContain('Gemisch aus 50 % HFC-125 × 3.740 + 50 % HFC-32 × 771');
    expect(text).toContain('= 4,51 t CO2e');
  });

  it('renders the RFI surcharge for flights', () => {
    const flight = leaves(tree).find((l) => l.emissionLine?.streamCode === 'travel_air')!;
    expect(renderExplanation(flight, 'en').join('\n')).toContain('Non-CO2 effect of flights (RFI): CO2 × 1.7');
    expect(flight.value).toBeCloseTo(170, 9);
  });

  it('renders sums with shares', () => {
    const text = renderExplanation(tree, 'de', (k) => (k === 'ghg.scope1' ? 'Scope 1' : k));
    expect(text[1]).toBe('Summe aus 3 Positionen:');
    expect(text[2]).toMatch(/^ {2}Scope 1: 6,24 t CO2e \(\d+(,\d)? %\)$/);
  });
});

describe('explainCosts', () => {
  it('sums real costs without shadow prices and explains price × quantity', () => {
    const tree = explainCosts(input, out);
    checkSums(tree);
    const real = out.costs.filter((c) => !c.isShadow).reduce((s, c) => s + c.amountEur, 0);
    expect(tree.value).toBeCloseTo(real, 9);
    const work = leaves(tree).filter((l) => l.costLine?.costKind === 'energy_work');
    expect(work.reduce((s, l) => s + l.value, 0)).toBeCloseTo(150 * 0.2, 9);
    // costs follow the sub-meter allocation: machining got 85 of 150 kWh
    expect(work.map((l) => renderExplanation(l, 'de')[0])).toContain('85 kWh × 0,2 €/kWh = 17 €');
  });

  it('includes shadow costs on request', () => {
    const tree = explainCosts(input, out, { includeShadow: true });
    expect(tree.children.map((c) => c.labelKey)).toContain('cost.carbon_internal');
  });
});
