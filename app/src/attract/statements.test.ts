import { describe, expect, it } from 'vitest';
import { parseAppData } from '../data/appData';
import demoData from '../data/demo-data.json';
import { buildYearModel } from '../model/drill';
import { defaultScenarioState, runScenario } from '../scenario/scenarioRun';
import { attractStatements } from './statements';

const data = parseAppData(demoData);
const model = (y: number) => buildYearModel(data, data.yearData.find((d) => d.year === y)!, 'location');
const list = attractStatements(model(2026), model(2023), runScenario(data, defaultScenarioState(data)));
const by = (station: string) => list.find((s) => s.station === station)!;

describe('idle tour statements (demo 2026)', () => {
  it('one statement per station', () => {
    expect(list.map((s) => s.station)).toEqual(['overview', 'scope3_edge', 'hardening_furnace', 'trend', 'roof_pv']);
  });

  it('numbers come from the core', () => {
    expect(by('overview').params.value!.value / 1000).toBeCloseTo(38411, 0);
    expect(by('scope3_edge').params.share!.value).toBeCloseTo(0.866, 2);
    expect(by('hardening_furnace').key).toBe('attract.furnaceLargest');
    expect(by('hardening_furnace').params.share!.value).toBeCloseTo(0.337, 2);
    expect(by('trend').key).toBe('attract.trendDown');
    expect(by('trend').params.share!.value).toBeCloseTo(0.18, 2);
    const target = by('roof_pv');
    expect(target.params.pct!.value).toBe(42);
    expect(target.params.year!.value).toBe(2030);
    expect(target.subKey).toBe('attract.planReaches');
    expect(target.params.plan!.value).toBeGreaterThan(0.05);
    expect(target.params.plan!.value).toBeLessThan(0.15);
  });
});
