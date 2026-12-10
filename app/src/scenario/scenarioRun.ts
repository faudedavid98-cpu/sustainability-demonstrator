import { calculateScenario, type ScenarioOutput } from '@sustainability/core';
import type { AppData } from '../data/appData';

/** Settings of the scenario screen (presenter mode). */
export interface ScenarioState {
  /** Chosen predefined scenario, null once measures were switched by hand. */
  scenarioId: number | null;
  enabledMeasureIds: number[];
  /** Market CO2 price from the year after the reference year; null = price table. */
  carbonPriceEurPerT: number | null;
  /** Location-based grid factor in the end year; null = constant (decision O-14). */
  gridLocationKgPerKwhEnd: number | null;
}

/** Default: "Plan 2030" (decision AP18: the demo shows its gap honestly). */
export const DEFAULT_SCENARIO_ID = 2;

export function defaultScenarioState(data: AppData): ScenarioState {
  const sc = data.scenario.scenarios.find((s) => s.id === DEFAULT_SCENARIO_ID) ?? data.scenario.scenarios[0];
  return {
    scenarioId: sc?.id ?? null,
    enabledMeasureIds: sc?.measureIds ?? data.scenario.measures.map((m) => m.id),
    carbonPriceEurPerT: null,
    gridLocationKgPerKwhEnd: null,
  };
}

/** Runs the scenario calculation of the core (about 3 ms) on the snapshot. */
export function runScenario(data: AppData, s: ScenarioState): ScenarioOutput {
  return calculateScenario({
    reference: data.scenario.reference,
    actuals: data.scenario.actuals,
    targets: data.scenario.targets,
    measures: data.scenario.measures,
    endYear: data.scenario.endYear,
    fundingFactors: data.scenario.fundingFactors,
    fundingConversions: data.scenario.fundingConversions,
    settings: {
      enabledMeasureIds: s.enabledMeasureIds,
      carbonPriceEurPerT: s.carbonPriceEurPerT,
      gridLocationKgPerKwhEnd: s.gridLocationKgPerKwhEnd,
      internalCarbonPriceEurPerT: null,
    },
  });
}
