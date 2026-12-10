// Input and output types of the calculation core.
// The input mirrors the database tables (camelCase) so an adapter can fill it
// with plain SELECTs. The core never touches a database itself.

export type Scope2Method = 'location' | 'market';
export type Boundary = 'combustion' | 'upstream' | 'well_to_wheel' | 'lifecycle' | 'spend';
export type DataQuality = 'measured' | 'calculated' | 'estimated';

export interface Unit {
  code: string;
  dimension: string;
  toBaseFactor: number;
}

export interface GwpValue {
  gwpSet: string;
  gas: string;
  value: number;
}

export interface RefrigerantComponent {
  blend: string;
  component: string;
  massShare: number;
  sourceRef: string;
}

export interface OrgUnit {
  id: number;
  parentId: number | null;
  code: string;
  nameKey: string;
  country: string;
}

export interface GhgCategory {
  code: string;
  scope: 1 | 2 | 3;
  scope3CategoryNo: number | null;
  nameKey: string;
  sortOrder: number;
}

export interface EmissionSource {
  id: number;
  parentId: number | null;
  orgUnitId: number;
  ghgCategoryCode: string | null;
  code: string;
  nameKey: string;
  role: 'consumer' | 'generator' | 'storage' | 'grouping';
  sortOrder: number;
}

export interface DataStream {
  id: number;
  sourceId: number;
  code: string;
  activityType: string;
  unitCode: string;
  originKind: string;
  resolution: string;
  partOfStreamId: number | null;
}

/** Only current records: the adapter filters `superseded_by IS NULL`. */
export interface ActivityRecord {
  id: number;
  streamId: number;
  periodStart: string; // ISO 8601 UTC, e.g. 2023-01-01T00:00:00Z
  periodEnd: string;
  quantity: number;
  unitCode: string;
  dataQuality: DataQuality;
  spendEur: number | null;
  supplierRef: string | null;
}

export interface FactorSet {
  id: number;
  publisher: string;
  title: string;
  version: string;
  url: string | null;
  license: string | null;
  referenceYear: number | null;
}

export interface EmissionFactor {
  id: number;
  factorSetId: number;
  code: string;
  activityType: string;
  region: string;
  validYear: number;
  gas: string; // CO2, CH4, N2O, HFC, CO2e, ...
  gasDetail: string | null; // 'fossil', 'R410A', ...
  value: number; // kg gas per 1 perUnitCode
  perUnitCode: string;
  boundary: Boundary;
  scope2Method: Scope2Method | null;
  gwpBasis: string | null; // for gas = CO2e
  sourceRef: string | null;
  note: string | null;
}

/**
 * Manual factor adjustment (decision 2026-12-10): the original factor stays,
 * the adjustment is its own approved record with reason, author and date.
 * It replaces all gas rows of the matching original factor.
 */
export interface FactorAdjustment {
  id: number;
  factorCode: string;
  boundary: Boundary;
  scope2Method: Scope2Method | null;
  supplierRef: string | null; // null = all records; otherwise only records of this supplier
  validFromYear: number;
  validToYear: number | null;
  gas: string; // usually 'CO2e'
  gasDetail: string | null;
  value: number;
  perUnitCode: string;
  gwpBasis: string | null;
  reason: string;
  evidence: string | null;
  createdBy: string;
  createdAt: string;
  approvedBy: string;
  approvedAt: string;
}

export interface FactorAssignment {
  id: number;
  streamId: number;
  factorCode: string;
  boundary: Boundary;
  resultCategoryCode: string;
  scope2Method: Scope2Method | null;
  validFrom: string;
  validTo: string | null;
}

export interface EnergyContract {
  id: number;
  orgUnitId: number;
  carrier: 'electricity' | 'natural_gas' | 'district_heat';
  supplier: string;
  product: string | null;
  validFrom: string;
  validTo: string | null;
  renewableShare: number | null;
  supplierFactorKgPerKwh: number | null;
  certificateType: 'GO' | 'PPA' | 'none' | null;
  certificateMwh: number | null;
}

export type PriceKind =
  | 'energy_work'
  | 'energy_capacity'
  | 'grid_fee'
  | 'fuel'
  | 'carbon_behg'
  | 'carbon_ets2'
  | 'carbon_internal'
  | 'feed_in'
  | 'charging_revenue'
  // Scope 3 purchases and services (demo data 2026-12-10): quantity × unit price
  | 'material'
  | 'freight'
  | 'travel'
  | 'waste_disposal'
  | 'scrap_revenue';

export interface Price {
  id: number;
  kind: PriceKind;
  activityType: string | null;
  contractId: number | null;
  validFrom: string;
  validTo: string | null;
  valueEur: number;
  perUnitCode: string;
  isScenario: boolean;
  sourceNote: string | null;
}

export interface CalculationConfig {
  gwpSet: string; // 'AR6'
  timeZone: string; // 'Europe/Berlin'
  scope2TotalMethod: Scope2Method;
  internalCarbonPriceEurPerT: number;
  /** Radiative forcing multiplier on CO2 of flights; 1 = none. */
  aviationRfiMultiplier: number;
  /** Activity types that are flights (RFI applies). */
  aviationActivityTypes: string[];
  /** Use scenario prices (e.g. ETS 2) instead of real ones. */
  useScenarioPrices: boolean;
}

export interface CalculationInput {
  reportingYear: number;
  config: CalculationConfig;
  units: Unit[];
  gwpValues: GwpValue[];
  refrigerantComponents: RefrigerantComponent[];
  orgUnits: OrgUnit[];
  categories: GhgCategory[];
  sources: EmissionSource[];
  streams: DataStream[];
  records: ActivityRecord[];
  /** Factor sets pinned for this year, in priority order (first match wins). */
  factorSets: FactorSet[];
  factors: EmissionFactor[];
  adjustments: FactorAdjustment[];
  assignments: FactorAssignment[];
  contracts: EnergyContract[];
  prices: Price[];
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

/** Where a factor value comes from: shown behind every info button. */
export interface FactorProvenance {
  kind: 'published' | 'adjusted' | 'contract' | 'fallback';
  factorSetId: number | null;
  publisher: string | null;
  title: string | null;
  version: string | null;
  url: string | null;
  license: string | null;
  sourceRef: string | null;
  region: string | null;
  validYear: number | null;
  note: string | null;
  adjustment: {
    id: number;
    reason: string;
    evidence: string | null;
    createdBy: string;
    createdAt: string;
    approvedBy: string;
    approvedAt: string;
    /** Original published CO2e per unit that the adjustment replaces (null if none). */
    originalCo2ePerUnit: number | null;
  } | null;
  contract: { id: number; supplier: string; product: string | null; certificateType: string | null } | null;
}

/** One gas of a resolved factor, with its GWP derivation. */
export interface ResolvedGas {
  /** Stable key of this gas row (factor id, adjustment id or contract id). */
  key: string;
  gas: string; // display gas: CO2, CH4 (fossil), N2O, R410A, CO2e, RFI
  factorId: number | null;
  valuePerUnit: number; // kg gas per factor unit
  gwp: number;
  gwpDerivation: GwpDerivation;
}

export interface GwpDerivation {
  gwpSet: string; // AR6, or source basis for CO2e
  gas: string;
  value: number;
  /** For blends: the components that make up the GWP. */
  components: { component: string; massShare: number; gwp: number; sourceRef: string }[] | null;
  note: string | null;
}

/** A factor resolved for one stream, year and method (all gases). */
export interface ResolvedFactor {
  key: string;
  code: string;
  boundary: Boundary;
  scope2Method: Scope2Method | null;
  perUnitCode: string;
  gases: ResolvedGas[];
  /** Sum over gases of value × GWP, kg CO2e per factor unit. */
  co2ePerUnit: number;
  provenance: FactorProvenance;
}

export type IssueCode =
  | 'factor_missing'
  | 'unit_mismatch'
  | 'gwp_missing'
  | 'assignment_missing'
  | 'period_crosses_year'
  | 'allocation_exceeds_parent'
  | 'allocation_basis_zero'
  | 'market_fallback_location'
  | 'certificates_insufficient'
  | 'factor_region_fallback'
  | 'factor_year_mismatch'
  | 'gwp_basis_ar5'
  | 'price_missing'
  | 'rfi_applied'
  | 'contract_missing';

export interface Issue {
  code: IssueCode;
  severity: 'info' | 'warning' | 'error';
  streamId: number | null;
  sourceId: number | null;
  params: Record<string, string | number>;
}

/**
 * Emission bucket: all activity of one stream slice (stream, target source,
 * factor gas, method, category) within one local month. Monthly buckets are
 * what gets stored; finer detail is recomputed on demand (deterministic).
 */
export interface EmissionBucket {
  month: string; // 'YYYY-MM' local time
  streamId: number;
  sourceId: number; // target source after sub-meter allocation
  orgUnitId: number;
  categoryCode: string;
  scope: 1 | 2 | 3;
  scope2Method: Scope2Method | null;
  factorKey: string;
  gasKey: string;
  gas: string;
  /** Activity quantity in the stream's own unit (after allocation). */
  quantity: number;
  quantityUnit: string;
  quantityInFactorUnit: number;
  gasKg: number;
  gwp: number;
  co2eKg: number;
  recordCount: number;
  quality: Record<DataQuality, number>; // quantity per data quality
  /** Sub-meter whose share of the parent meter this is; null = not allocated or remainder. */
  allocationStreamId: number | null;
  /** True if the quantity is a share of a parent meter (sub-meter or remainder). */
  allocated: boolean;
  /** Factor assignment that produced the bucket (needed to re-apply factors, AP17). */
  assignmentId: number;
  /** Supplier of the records (supplier-specific factor adjustments). */
  supplierRef: string | null;
}

export interface CostBucket {
  month: string;
  streamId: number | null;
  sourceId: number;
  orgUnitId: number;
  costKind: PriceKind;
  priceId: number | null;
  basisQuantity: number; // kWh, l, kg, kW or t CO2e
  basisUnit: string;
  unitPriceEur: number;
  amountEur: number; // negative = revenue
  /** Shadow costs (internal carbon price) are not real expenses. */
  isShadow: boolean;
}

export interface CalculationOutput {
  engineVersion: string;
  reportingYear: number;
  config: CalculationConfig;
  factors: ResolvedFactor[];
  emissions: EmissionBucket[];
  costs: CostBucket[];
  issues: Issue[];
}
