import { describe, expect, it } from 'vitest';
import { parseAppData } from '../data/appData';
import demoData from '../data/demo-data.json';
import { assetValueWithin, buildYearModel, findSourceNodes, visibleChildren } from './drill';
import { LABEL_SETS, SCENE_ASSETS } from './sceneAssets';

const data = parseAppData(demoData);
const yd2026 = data.yearData.find((y) => y.year === 2026)!;
const model = buildYearModel(data, yd2026, 'location');

const sumOf = (ids: string[], key: 'co2eKg' | 'realEur') => ids.reduce((s, id) => s + model.nodes.get(id)![key], 0);

describe('drill model', () => {
  it('covers all four demo years', () => {
    expect(data.years).toEqual([2023, 2024, 2025, 2026]);
  });

  it('total CO2e equals the sum of the scopes and the core result', () => {
    const scopes = model.root.childIds;
    expect(scopes).toEqual(['scope:1', 'scope:2', 'scope:3']);
    expect(sumOf(scopes, 'co2eKg')).toBeCloseTo(model.root.co2eKg, 3);
    const core = yd2026.output.emissions
      .filter((b) => b.scope !== 2 || b.scope2Method === 'location')
      .reduce((s, b) => s + b.co2eKg, 0);
    expect(model.root.co2eKg).toBeCloseTo(core, 3);
  });

  it('real costs are attributed once: total equals all real cost buckets', () => {
    const real = yd2026.output.costs.filter((c) => !c.isShadow).reduce((s, c) => s + c.amountEur, 0);
    expect(model.root.realEur).toBeCloseTo(real, 2);
    const scopes = sumOf(model.root.childIds, 'realEur');
    const extras = sumOf(model.root.euroOnlyChildIds, 'realEur');
    expect(scopes + extras).toBeCloseTo(real, 2);
    // upstream energy (Scope 3 cat. 3) carries no costs: they sit with the source in Scope 1/2
    expect(model.nodes.get('scope:3/category:s3_c03')!.realEur).toBe(0);
    expect(model.nodes.get('scope:1/category:s1_stationary/source:10/source:11')!.realEur).toBeGreaterThan(400_000);
  });

  it('shadow value equals the internal carbon price buckets of the core (location-based)', () => {
    const shadow = yd2026.output.costs.filter((c) => c.isShadow).reduce((s, c) => s + c.amountEur, 0);
    expect(model.root.shadowEur).toBeCloseTo(shadow, 0);
  });

  it('PV feed-in revenue shows up as euro-only child of the total', () => {
    const extra = model.nodes.get('extra:source:50');
    expect(extra?.realEur).toBeLessThan(0);
    expect(visibleChildren(model, model.root, 'co2e').map((c) => c.id)).not.toContain('extra:source:50');
    expect(visibleChildren(model, model.root, 'eur').map((c) => c.id)).toContain('extra:source:50');
  });

  it('assets sum their source nodes across scopes without double counting', () => {
    const furnace = model.nodes.get('asset:hardening_furnace')!;
    expect(furnace.childIds).toEqual([
      'scope:1/category:s1_stationary/source:10/source:11',
      'scope:3/category:s3_c03/source:10/source:11',
    ]);
    const gas = findSourceNodes(model.nodes, model.root, new Set(['gas_supply', 'hardening_furnace']));
    expect(gas.every((n) => n.sourceCode === 'gas_supply')).toBe(true);
  });

  it('scope view: asset values stay inside the scope', () => {
    const scope1 = model.nodes.get('scope:1')!;
    const inScope = assetValueWithin(model, 'hardening_furnace', scope1)!;
    const all = assetValueWithin(model, 'hardening_furnace', model.root)!;
    expect(inScope.co2eKg).toBeLessThan(all.co2eKg);
    expect(inScope.co2eKg).toBeCloseTo(model.nodes.get('scope:1/category:s1_stationary/source:10/source:11')!.co2eKg, 3);
  });

  it('labels of one level do not count a source twice', () => {
    for (const [set, anchors] of Object.entries(LABEL_SETS)) {
      const seen = new Set<string>();
      for (const anchor of anchors) {
        const asset = SCENE_ASSETS.find((a) => a.anchor === anchor);
        expect(asset, `${set}: ${anchor}`).toBeDefined();
        for (const s of asset!.sources) {
          expect(seen.has(s), `${set}: ${s} twice`).toBe(false);
          seen.add(s);
        }
      }
    }
  });

  it('node ids are stable across years and methods', () => {
    const market = buildYearModel(data, yd2026, 'market');
    expect([...market.nodes.keys()].filter((k) => k.startsWith('scope:1'))).toEqual([...model.nodes.keys()].filter((k) => k.startsWith('scope:1')));
    const y2023 = buildYearModel(data, data.yearData[0]!, 'location');
    expect(y2023.nodes.has('scope:1/category:s1_stationary/source:10/source:11')).toBe(true);
  });
});
