/**
 * Snapshot of the company database for the kiosk (AP9).
 * Written by db/tools/export-app-data.mjs; the app only reads it and runs the
 * calculation core on it (derivations, live scenarios). Nothing is estimated here.
 */
import type {
  CalculationInput,
  CalculationOutput,
  EmissionFactor,
  FactorAdjustment,
  FactorSet,
  FundingConversion,
  Measure,
  Scope2Method,
  Target,
  YearTotals,
} from '@sustainability/core';

export interface YearData {
  year: number;
  input: CalculationInput;
  output: CalculationOutput;
}

export interface ScenarioDef {
  id: number;
  nameKey: string;
  measureIds: number[];
}

export interface ScenarioData {
  reference: { input: CalculationInput; output: CalculationOutput };
  actuals: YearTotals[];
  targets: Target[];
  measures: Measure[];
  endYear: number;
  fundingFactors: EmissionFactor[];
  fundingConversions: FundingConversion[];
  scenarios: ScenarioDef[];
  /** measure id → source code it belongs to (for the measure card on a source). */
  measureSources: Record<string, string | null>;
}

/** Factor set incl. purpose: 'funding' sets (BAFA) are used only by the measure calculator. */
export interface LibrarySet extends FactorSet {
  region: string | null;
  purpose: 'inventory' | 'funding';
  publishedOn: string | null;
}

export interface LibraryCode {
  code: string;
  activityType: string;
  unit: string;
  boundary: string;
  categoryCode: string | null;
  descriptionDe: string;
}

/** Adjustment as stored in the company database, with status history (AP5, migration 0004). */
export interface StoredAdjustment extends Omit<FactorAdjustment, 'approvedBy' | 'approvedAt'> {
  status: 'draft' | 'approved' | 'withdrawn';
  approvedBy: string | null;
  approvedAt: string | null;
  withdrawnReason: string | null;
}

/** The whole factor library for the library screen (AP17). */
export interface LibraryData {
  sets: LibrarySet[];
  factors: EmissionFactor[];
  codes: LibraryCode[];
  adjustments: StoredAdjustment[];
  suppliers: { streamId: number; supplierRef: string }[];
}

export interface AppData {
  version: number;
  companyNameKey: string | null;
  years: number[];
  config: {
    scope2TotalMethod: Scope2Method;
    targetScope2Method: Scope2Method;
    internalCarbonPriceEurPerT: number;
  };
  translations: { de: Record<string, string>; en: Record<string, string> };
  yearData: YearData[];
  scenario: ScenarioData;
  library: LibraryData;
}

export const SUPPORTED_APP_DATA_VERSION = 2;

export function parseAppData(json: unknown): AppData {
  const data = json as AppData;
  if (!data || data.version !== SUPPORTED_APP_DATA_VERSION) {
    throw new Error(`App-Daten Version ${String(data?.version)} wird nicht unterstützt (erwartet ${SUPPORTED_APP_DATA_VERSION})`);
  }
  return data;
}
