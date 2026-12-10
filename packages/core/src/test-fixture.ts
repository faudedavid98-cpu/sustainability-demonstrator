// Small hand-made company for unit tests. All numbers are chosen so the
// expected results can be checked by hand (see engine.test.ts).

import type { ActivityRecord, CalculationInput, EmissionFactor } from './model.ts';
import { localMidnightUtcMs, toIsoUtc } from './time.ts';

const TZ = 'Europe/Berlin';
export const iso = (y: number, m: number, d: number) => toIsoUtc(localMidnightUtcMs(y, m, d, TZ));
const hour = (y: number, m: number, d: number, h: number) => toIsoUtc(localMidnightUtcMs(y, m, d, TZ) + h * 3_600_000);

let recordId = 1000;
export function rec(streamId: number, start: string, end: string, quantity: number, unitCode: string, extra: Partial<ActivityRecord> = {}): ActivityRecord {
  return { id: recordId++, streamId, periodStart: start, periodEnd: end, quantity, unitCode, dataQuality: 'measured', spendEur: null, supplierRef: null, ...extra };
}

let factorId = 1;
function ef(setId: number, code: string, gas: string, value: number, unit: string, extra: Partial<EmissionFactor> = {}): EmissionFactor {
  const [activityType] = code.split('.');
  return {
    id: factorId++,
    factorSetId: setId,
    code,
    activityType: activityType!,
    region: 'DE',
    validYear: 2024,
    gas,
    gasDetail: gas === 'CH4' ? 'fossil' : null,
    value,
    perUnitCode: unit,
    boundary: 'combustion',
    scope2Method: null,
    gwpBasis: null,
    sourceRef: `test ${code} ${gas}`,
    note: null,
    ...extra,
  };
}

/** Streams: 1 gas main, 2/3 gas sub-meters, 4 grid import, 5 consumption basis, 6 sub-meter machining,
 *  7 PV feed-in, 8 refrigerant R410A, 9 LPG (kg, factor in t), 10 flights, 11 steel (two suppliers). */
export function fixture(): CalculationInput {
  recordId = 1000;
  factorId = 1;
  const factors: EmissionFactor[] = [
    // natural gas: 0.2 kg CO2 + 0.001 kg CH4 (× 29.8) per kWh = 0.2298 kg CO2e/kWh
    ef(1, 'natural_gas.combustion', 'CO2', 0.2, 'kWh'),
    ef(1, 'natural_gas.combustion', 'CH4', 0.001, 'kWh'),
    ef(1, 'natural_gas.upstream', 'CO2', 0.03, 'kWh', { boundary: 'upstream' }),
    // electricity location-based: 0.4 kg CO2/kWh
    ef(1, 'electricity_grid.location', 'CO2', 0.4, 'kWh', { scope2Method: 'location' }),
    ef(1, 'electricity_grid.upstream', 'CO2', 0.05, 'kWh', { boundary: 'upstream' }),
    ef(1, 'lpg.mobile.combustion', 'CO2', 3000, 't'),
    ef(1, 'business_travel_air.well_to_wheel', 'CO2', 0.1, 'pkm', { boundary: 'well_to_wheel' }),
    // older set has a different gas factor; must lose against set 1 (priority)
    ef(2, 'natural_gas.combustion', 'CO2', 9.99, 'kWh'),
    // refrigerant set
    ef(3, 'refrigerant_r410a.leakage', 'HFC', 1, 'kg', { gasDetail: 'R410A', validYear: 2026 }),
    // UK material factor, CO2e with AR5 basis
    ef(4, 'steel_purchased.cradle_to_gate', 'CO2e', 2000, 't', { region: 'GB', boundary: 'lifecycle', gwpBasis: 'AR5', validYear: 2026 }),
  ];
  return {
    reportingYear: 2025,
    config: {
      gwpSet: 'AR6',
      timeZone: TZ,
      scope2TotalMethod: 'location',
      internalCarbonPriceEurPerT: 100,
      aviationRfiMultiplier: 1,
      aviationActivityTypes: ['business_travel_air'],
      useScenarioPrices: false,
    },
    units: [
      { code: 'kWh', dimension: 'energy', toBaseFactor: 1 },
      { code: 'MWh', dimension: 'energy', toBaseFactor: 1000 },
      { code: 'kg', dimension: 'mass', toBaseFactor: 1 },
      { code: 't', dimension: 'mass', toBaseFactor: 1000 },
      { code: 'l', dimension: 'volume', toBaseFactor: 1 },
      { code: 'pkm', dimension: 'passenger_transport', toBaseFactor: 1 },
      { code: 'kW', dimension: 'power', toBaseFactor: 1 },
    ],
    gwpValues: [
      { gwpSet: 'AR6', gas: 'CO2', value: 1 },
      { gwpSet: 'AR6', gas: 'CH4_fossil', value: 29.8 },
      { gwpSet: 'AR6', gas: 'N2O', value: 273 },
      { gwpSet: 'AR6', gas: 'HFC-32', value: 771 },
      { gwpSet: 'AR6', gas: 'HFC-125', value: 3740 },
      { gwpSet: 'AR5', gas: 'CH4_fossil', value: 30 },
    ],
    refrigerantComponents: [
      { blend: 'R410A', component: 'HFC-32', massShare: 0.5, sourceRef: 'ISO 817' },
      { blend: 'R410A', component: 'HFC-125', massShare: 0.5, sourceRef: 'ISO 817' },
    ],
    orgUnits: [
      { id: 1, parentId: null, code: 'co', nameKey: 'org.co', country: 'DE' },
      { id: 2, parentId: 1, code: 'plant', nameKey: 'org.plant', country: 'DE' },
    ],
    categories: [
      { code: 's1_stationary', scope: 1, scope3CategoryNo: null, nameKey: 'ghg.s1_stationary', sortOrder: 10 },
      { code: 's1_mobile', scope: 1, scope3CategoryNo: null, nameKey: 'ghg.s1_mobile', sortOrder: 11 },
      { code: 's1_fugitive', scope: 1, scope3CategoryNo: null, nameKey: 'ghg.s1_fugitive', sortOrder: 12 },
      { code: 's2_electricity', scope: 2, scope3CategoryNo: null, nameKey: 'ghg.s2_electricity', sortOrder: 20 },
      { code: 's3_c01', scope: 3, scope3CategoryNo: 1, nameKey: 'ghg.s3_c01', sortOrder: 31 },
      { code: 's3_c03', scope: 3, scope3CategoryNo: 3, nameKey: 'ghg.s3_c03', sortOrder: 33 },
      { code: 's3_c06', scope: 3, scope3CategoryNo: 6, nameKey: 'ghg.s3_c06', sortOrder: 36 },
    ],
    sources: [
      { id: 10, parentId: null, orgUnitId: 2, ghgCategoryCode: 's1_stationary', code: 'gas_supply', nameKey: 'source.gas_supply', role: 'grouping', sortOrder: 0 },
      { id: 11, parentId: 10, orgUnitId: 2, ghgCategoryCode: 's1_stationary', code: 'furnace', nameKey: 'source.furnace', role: 'consumer', sortOrder: 0 },
      { id: 12, parentId: 10, orgUnitId: 2, ghgCategoryCode: 's1_stationary', code: 'heating', nameKey: 'source.heating', role: 'consumer', sortOrder: 1 },
      { id: 40, parentId: null, orgUnitId: 2, ghgCategoryCode: 's2_electricity', code: 'electricity', nameKey: 'source.electricity', role: 'grouping', sortOrder: 0 },
      { id: 41, parentId: 40, orgUnitId: 2, ghgCategoryCode: 's2_electricity', code: 'machining', nameKey: 'source.machining', role: 'consumer', sortOrder: 0 },
      { id: 50, parentId: null, orgUnitId: 2, ghgCategoryCode: null, code: 'pv', nameKey: 'source.pv', role: 'generator', sortOrder: 0 },
      { id: 20, parentId: null, orgUnitId: 2, ghgCategoryCode: 's1_fugitive', code: 'ac', nameKey: 'source.ac', role: 'consumer', sortOrder: 0 },
      { id: 33, parentId: null, orgUnitId: 2, ghgCategoryCode: 's1_mobile', code: 'forklifts', nameKey: 'source.forklifts', role: 'consumer', sortOrder: 0 },
      { id: 72, parentId: null, orgUnitId: 1, ghgCategoryCode: 's3_c06', code: 'travel', nameKey: 'source.travel', role: 'consumer', sortOrder: 0 },
      { id: 61, parentId: null, orgUnitId: 1, ghgCategoryCode: 's3_c01', code: 'steel', nameKey: 'source.steel', role: 'consumer', sortOrder: 0 },
    ],
    streams: [
      { id: 1, sourceId: 10, code: 'gas_main', activityType: 'natural_gas', unitCode: 'kWh', originKind: 'invoice', resolution: 'month', partOfStreamId: null },
      { id: 2, sourceId: 11, code: 'gas_furnace', activityType: 'natural_gas', unitCode: 'kWh', originKind: 'meter', resolution: 'day', partOfStreamId: 1 },
      { id: 3, sourceId: 12, code: 'gas_heating', activityType: 'natural_gas', unitCode: 'kWh', originKind: 'meter', resolution: 'day', partOfStreamId: 1 },
      { id: 4, sourceId: 40, code: 'el_grid', activityType: 'electricity_grid', unitCode: 'kWh', originKind: 'meter', resolution: 'hour', partOfStreamId: null },
      { id: 5, sourceId: 40, code: 'el_consumption', activityType: 'electricity_consumption', unitCode: 'kWh', originKind: 'derived', resolution: 'hour', partOfStreamId: null },
      { id: 6, sourceId: 41, code: 'el_machining', activityType: 'electricity_consumption', unitCode: 'kWh', originKind: 'meter', resolution: 'hour', partOfStreamId: 5 },
      { id: 7, sourceId: 50, code: 'pv_feed_in', activityType: 'electricity_pv_feed_in', unitCode: 'kWh', originKind: 'meter', resolution: 'hour', partOfStreamId: null },
      { id: 8, sourceId: 20, code: 'refrigerant_r410a', activityType: 'refrigerant_r410a', unitCode: 'kg', originKind: 'logbook', resolution: 'day', partOfStreamId: null },
      { id: 9, sourceId: 33, code: 'lpg', activityType: 'lpg', unitCode: 'kg', originKind: 'invoice', resolution: 'month', partOfStreamId: null },
      { id: 10, sourceId: 72, code: 'travel_air', activityType: 'business_travel_air', unitCode: 'pkm', originKind: 'invoice', resolution: 'year', partOfStreamId: null },
      { id: 11, sourceId: 61, code: 'purchase_steel', activityType: 'steel_purchased', unitCode: 't', originKind: 'invoice', resolution: 'month', partOfStreamId: null },
    ],
    records: [
      // gas: January main meter 1000 kWh; sub-meters daily: furnace 600, heating 300 -> rest 100
      rec(1, iso(2025, 1, 1), iso(2025, 2, 1), 1000, 'kWh'),
      rec(2, iso(2025, 1, 1), iso(2025, 1, 2), 400, 'kWh'),
      rec(2, iso(2025, 1, 2), iso(2025, 1, 3), 200, 'kWh'),
      rec(3, iso(2025, 1, 5), iso(2025, 1, 6), 300, 'kWh', { dataQuality: 'estimated' }),
      // electricity: two hours. Hour 1: grid 100, consumption 100 (no PV), machining 60.
      // Hour 2 (noon, PV): grid 50, consumption 200, machining 100 -> machining gets 50 × 100/200 = 25
      rec(4, hour(2025, 3, 3, 8), hour(2025, 3, 3, 9), 100, 'kWh'),
      rec(5, hour(2025, 3, 3, 8), hour(2025, 3, 3, 9), 100, 'kWh', { dataQuality: 'calculated' }),
      rec(6, hour(2025, 3, 3, 8), hour(2025, 3, 3, 9), 60, 'kWh'),
      rec(4, hour(2025, 3, 3, 12), hour(2025, 3, 3, 13), 50, 'kWh'),
      rec(5, hour(2025, 3, 3, 12), hour(2025, 3, 3, 13), 200, 'kWh', { dataQuality: 'calculated' }),
      rec(6, hour(2025, 3, 3, 12), hour(2025, 3, 3, 13), 100, 'kWh'),
      rec(7, hour(2025, 3, 3, 12), hour(2025, 3, 3, 13), 30, 'kWh'),
      // refrigerant: 2 kg R410A -> 2 × (0.5 × 771 + 0.5 × 3740) = 4511 kg CO2e
      rec(8, iso(2025, 7, 1), iso(2025, 7, 2), 2, 'kg'),
      // LPG: 500 kg = 0.5 t × 3000 = 1500 kg CO2
      rec(9, iso(2025, 2, 1), iso(2025, 3, 1), 500, 'kg'),
      // flights: 1000 pkm × 0.1 = 100 kg CO2
      rec(10, iso(2025, 1, 1), iso(2026, 1, 1), 1000, 'pkm'),
      // steel: 10 t market, 5 t low-carbon supplier
      rec(11, iso(2025, 4, 1), iso(2025, 5, 1), 10, 't', { supplierRef: 'supplier.market' }),
      rec(11, iso(2025, 4, 1), iso(2025, 5, 1), 5, 't', { supplierRef: 'supplier.green' }),
      // a record of another year must be ignored
      rec(1, iso(2024, 12, 1), iso(2025, 1, 1), 99999, 'kWh'),
    ],
    factorSets: [
      { id: 1, publisher: 'UBA', title: 'UBA-Liste', version: '2.1', url: 'https://uba.example', license: 'CC0 1.0', referenceYear: 2024 },
      { id: 2, publisher: 'UBA', title: 'UBA-Liste alt', version: '1.1', url: null, license: 'CC0 1.0', referenceYear: 2023 },
      { id: 3, publisher: 'custom', title: 'Kältemittel', version: 'refrigerants-1', url: null, license: null, referenceYear: 2026 },
      { id: 4, publisher: 'DESNZ', title: 'DESNZ 2026', version: '2026-v1.2', url: null, license: 'OGL', referenceYear: 2026 },
    ],
    factors,
    adjustments: [],
    assignments: [
      { id: 1, streamId: 1, factorCode: 'natural_gas.combustion', boundary: 'combustion', resultCategoryCode: 's1_stationary', scope2Method: null, validFrom: iso(2023, 1, 1), validTo: null },
      { id: 2, streamId: 1, factorCode: 'natural_gas.upstream', boundary: 'upstream', resultCategoryCode: 's3_c03', scope2Method: null, validFrom: iso(2023, 1, 1), validTo: null },
      { id: 3, streamId: 4, factorCode: 'electricity_grid.location', boundary: 'combustion', resultCategoryCode: 's2_electricity', scope2Method: 'location', validFrom: iso(2023, 1, 1), validTo: null },
      { id: 4, streamId: 4, factorCode: 'electricity_grid.upstream', boundary: 'upstream', resultCategoryCode: 's3_c03', scope2Method: null, validFrom: iso(2023, 1, 1), validTo: null },
      { id: 5, streamId: 8, factorCode: 'refrigerant_r410a.leakage', boundary: 'combustion', resultCategoryCode: 's1_fugitive', scope2Method: null, validFrom: iso(2023, 1, 1), validTo: null },
      { id: 6, streamId: 9, factorCode: 'lpg.mobile.combustion', boundary: 'combustion', resultCategoryCode: 's1_mobile', scope2Method: null, validFrom: iso(2023, 1, 1), validTo: null },
      { id: 7, streamId: 10, factorCode: 'business_travel_air.well_to_wheel', boundary: 'well_to_wheel', resultCategoryCode: 's3_c06', scope2Method: null, validFrom: iso(2023, 1, 1), validTo: null },
      { id: 8, streamId: 11, factorCode: 'steel_purchased.cradle_to_gate', boundary: 'lifecycle', resultCategoryCode: 's3_c01', scope2Method: null, validFrom: iso(2023, 1, 1), validTo: null },
    ],
    contracts: [
      // green power with certificates for 0.075 MWh = 75 kWh of the 150 kWh grid import -> 50 % covered
      { id: 1, orgUnitId: 1, carrier: 'electricity', supplier: 'Stadtwerke', product: 'Grün', validFrom: iso(2025, 1, 1), validTo: null, renewableShare: 1, supplierFactorKgPerKwh: 0, certificateType: 'GO', certificateMwh: 0.075 },
    ],
    prices: [
      { id: 1, kind: 'energy_work', activityType: 'electricity_grid', contractId: 1, validFrom: iso(2025, 1, 1), validTo: iso(2026, 1, 1), valueEur: 0.2, perUnitCode: 'kWh', isScenario: false, sourceNote: null },
      { id: 2, kind: 'energy_capacity', activityType: 'electricity_grid', contractId: null, validFrom: iso(2025, 1, 1), validTo: iso(2026, 1, 1), valueEur: 120, perUnitCode: 'kW', isScenario: false, sourceNote: null },
      { id: 3, kind: 'fuel', activityType: 'natural_gas', contractId: null, validFrom: iso(2025, 1, 1), validTo: iso(2026, 1, 1), valueEur: 0.05, perUnitCode: 'kWh', isScenario: false, sourceNote: null },
      { id: 4, kind: 'feed_in', activityType: 'electricity_pv_feed_in', contractId: null, validFrom: iso(2025, 1, 1), validTo: iso(2026, 1, 1), valueEur: 0.06, perUnitCode: 'kWh', isScenario: false, sourceNote: null },
      { id: 5, kind: 'carbon_behg', activityType: null, contractId: null, validFrom: iso(2025, 1, 1), validTo: iso(2026, 1, 1), valueEur: 55, perUnitCode: 't', isScenario: false, sourceNote: null },
      { id: 6, kind: 'carbon_ets2', activityType: null, contractId: null, validFrom: iso(2025, 1, 1), validTo: null, valueEur: 80, perUnitCode: 't', isScenario: true, sourceNote: null },
      { id: 7, kind: 'fuel', activityType: 'lpg', contractId: null, validFrom: iso(2025, 1, 1), validTo: iso(2026, 1, 1), valueEur: 1000, perUnitCode: 't', isScenario: false, sourceNote: null },
    ],
  };
}
