import { createContext, useContext } from 'react';
import type { ScenarioExplanation } from '@sustainability/core';
import type { ValueUnit } from '../model/drill';

/** What an info button explains. */
export type InfoTarget =
  | { kind: 'node'; nodeId: string; unit: ValueUnit }
  | { kind: 'shadow'; nodeId: string }
  | { kind: 'scenario'; explanation: ScenarioExplanation; title?: string; note?: string }
  | { kind: 'scenarioCosts'; year: number };

export interface InfoContextValue {
  open: (target: InfoTarget) => void;
}

export const InfoContext = createContext<InfoContextValue>({ open: () => {} });

export function useInfo(): InfoContextValue {
  return useContext(InfoContext);
}
