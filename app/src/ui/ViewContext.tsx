import { createContext, useContext } from 'react';
import type { Scope2Method, ScenarioOutput } from '@sustainability/core';
import type { ScenarioState } from '../scenario/scenarioRun';
import type { PresentationMode } from '../config';
import type { DrillNode, ValueUnit, YearModel } from '../model/drill';

/** Shared view state: year, unit, method, mode and navigation. */
export interface ViewContextValue {
  year: number;
  unit: ValueUnit;
  method: Scope2Method;
  mode: PresentationMode;
  model: YearModel;
  /** Current node (null on the overview or the scenario screen). */
  current: DrillNode | null;
  setYear: (year: number) => void;
  /** Live scenario result for the current settings (measure cards, scenario screen). */
  scenario: ScenarioOutput;
  scenarioState: ScenarioState;
  setScenarioState: (s: ScenarioState) => void;
  /** Opens a node one level deeper. */
  openNode: (nodeId: string) => void;
  /** Opens the scenario screen (presenter mode only). */
  openScenarios: (measureId?: number) => void;
  /** Opens the factor library, optionally at one factor code (AP17). */
  openLibrary: (code?: string) => void;
}

export const ViewContext = createContext<ViewContextValue | null>(null);

export function useView(): ViewContextValue {
  const ctx = useContext(ViewContext);
  if (!ctx) throw new Error('useView must be used inside ViewContext');
  return ctx;
}
