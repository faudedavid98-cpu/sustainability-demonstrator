export { convertMass, UnitTable, type MassUnit } from './units.ts';
export { calculateYear, ENGINE_VERSION } from './engine.ts';
export { deriveAssignments, type FactorCode, type AssignmentDraft } from './assignments.ts';
export { explainEmissions, explainCosts, findExplanation } from './explain.ts';
export type { Explanation, EmissionLine, CostLine, GasTerm, MonthValue, EmissionExplainOptions } from './explain.ts';
export { renderExplanation, formatNumber, type Lang } from './render.ts';
export { yearCalendar, localMidnightUtcMs, monthKey } from './time.ts';
export type * from './model.ts';
