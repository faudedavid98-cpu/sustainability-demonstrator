/**
 * Applies approved kiosk adjustments to the snapshot (AP17). Only the latest
 * reporting year is recalculated (earlier years stay frozen, decision AP5);
 * the scenario reference and the actual totals of that year follow.
 * The arithmetic is done by the calculation core (recalculateFactors).
 */
import { recalculateFactors, yearTotals, type CalculationInput, type CalculationOutput, type FactorAdjustment } from '@sustainability/core';
import type { AppData } from '../data/appData';

export function latestYear(data: AppData): number {
  return data.years[data.years.length - 1]!;
}

function withExtra(input: CalculationInput, extra: FactorAdjustment[]): CalculationInput {
  return { ...input, adjustments: [...input.adjustments, ...extra.filter((a) => a.validFromYear <= input.reportingYear)] };
}

/** Result of the latest year with the given extra adjustments. */
export function recalcLatest(data: AppData, extra: FactorAdjustment[]): { input: CalculationInput; output: CalculationOutput } {
  const yd = data.yearData.find((y) => y.year === latestYear(data))!;
  const input = withExtra(yd.input, extra);
  return { input, output: extra.length === 0 ? yd.output : recalculateFactors(input, yd.output) };
}

export function applyAdjustments(base: AppData, extra: FactorAdjustment[]): AppData {
  if (extra.length === 0) return base;
  const year = latestYear(base);
  const latest = recalcLatest(base, extra);
  const ref = base.scenario.reference;
  const reference =
    ref.input.reportingYear === year
      ? (() => {
          const input = withExtra(ref.input, extra);
          return { input, output: recalculateFactors(input, ref.output) };
        })()
      : ref;
  return {
    ...base,
    yearData: base.yearData.map((y) => (y.year === year ? { year, ...latest } : y)),
    scenario: {
      ...base.scenario,
      reference,
      actuals: base.scenario.actuals.map((a) => (a.year === year ? yearTotals(latest.output) : a)),
    },
  };
}
