// Master data and storyline of the fictitious "Musterwerk Metall GmbH" (AP6).
// All numbers are invented but sized to be plausible for a metal parts supplier
// with about 400 employees, one plant plus a warehouse (see docs/demo-daten.md).

export const YEARS = [2023, 2024, 2025, 2026];

// ---------------------------------------------------------------------------
// Storyline 2023-2026: "progress with a setback" (default proposal, see docs).
// Everything that changes over time lives here, so a different story only
// needs a different object.
// ---------------------------------------------------------------------------
export const STORY = {
  id: 'progress_with_setback',
  productionT: { 2023: 9800, 2024: 10600, 2025: 10300, 2026: 10100 },
  turnoverMEUR: { 2023: 86.4, 2024: 93.1, 2025: 90.2, 2026: 89.0 },
  employeesFTE: { 2023: 392, 2024: 405, 2025: 401, 2026: 398 },
  pv: [
    { from: '2023-01-01', kWp: 400 },
    { from: '2024-07-01', kWp: 950 }, // roof extension
  ],
  greenPowerFrom: '2025-01-01',
  heatPumpFrom: '2026-01-01',
  heatPumpShare: 0.75, // share of hall heating covered by the heat pump
  burnerOptimisationFrom: '2026-03-01',
  burnerSaving: 0.08, // specific gas saving of the hardening furnace
  fleet: {
    carsDiesel: { 2023: 16, 2024: 14, 2025: 9, 2026: 6 },
    carsPetrol: { 2023: 6, 2024: 5, 2025: 3, 2026: 2 },
    carsElectric: { 2023: 4, 2024: 6, 2025: 10, 2026: 14 },
    vansDiesel: { 2023: 6, 2024: 6, 2025: 6, 2026: 6 },
    forkliftsLpg: { 2023: 6, 2024: 6, 2025: 3, 2026: 2 },
    forkliftsElectric: { 2023: 4, 2024: 4, 2025: 7, 2026: 8 },
  },
  employeeEvs: { 2023: 12, 2024: 20, 2025: 30, 2026: 38 }, // employees charging at work
  steelSupplierLowCarbonShare: { 2023: 0, 2024: 0, 2025: 0.25, 2026: 0.35 },
  // logbook entries of refrigerant refills (= leakage), kg
  refrigerantRefills: [
    { date: '2023-07-18', gas: 'r410a', kg: 4.2 },
    { date: '2024-06-27', gas: 'r410a', kg: 6.8 },
    { date: '2024-11-05', gas: 'r410a', kg: 1.5 },
    { date: '2025-08-21', gas: 'r410a', kg: 2.1 },
    { date: '2026-07-09', gas: 'r32', kg: 0.8 },
  ],
  // data quality story: a sub-meter outage (estimated) and an invoice correction (superseded)
  meterOutage: { stream: 'el_machining', from: '2024-03-12', days: 3 },
  invoiceCorrection: { stream: 'gas_main', month: '2024-11', wrongFactor: 1.12 },
};

// ---------------------------------------------------------------------------
// Organisation tree
// ---------------------------------------------------------------------------
export const ORG_UNITS = [
  { id: 1, parent: null, kind: 'company', code: 'mwm', de: 'Musterwerk Metall GmbH', en: 'Musterwerk Metall GmbH' },
  { id: 2, parent: 1, kind: 'site', code: 'plant', de: 'Hauptwerk', en: 'Main plant' },
  { id: 3, parent: 2, kind: 'building', code: 'hall_machining', de: 'Halle Zerspanung und Montage', en: 'Machining and assembly hall' },
  { id: 4, parent: 2, kind: 'building', code: 'hall_hardening', de: 'Härterei', en: 'Hardening shop' },
  { id: 5, parent: 2, kind: 'building', code: 'hall_paint', de: 'Lackiererei', en: 'Paint shop' },
  { id: 6, parent: 2, kind: 'building', code: 'office', de: 'Verwaltung', en: 'Office building' },
  { id: 7, parent: 2, kind: 'area', code: 'outdoor', de: 'Außengelände, Parkplatz und Ladepark', en: 'Outdoor area, car park and charging park' },
  { id: 8, parent: 1, kind: 'site', code: 'warehouse', de: 'Logistiklager', en: 'Logistics warehouse' },
];

export const FLOOR_AREA_M2 = { 3: 12500, 4: 2800, 5: 2600, 6: 3600, 8: 6000 };

// ---------------------------------------------------------------------------
// Emission sources (drilldown axis 2). scene: glTF node name placeholder for AP7.
// ---------------------------------------------------------------------------
export const SOURCES = [
  // Scope 1 stationary
  { id: 10, code: 'gas_supply', org: 2, cat: 's1_stationary', role: 'grouping', de: 'Erdgas Hauptwerk', en: 'Natural gas main plant', scene: 'gas_station' },
  { id: 11, parent: 10, code: 'hardening_furnace', org: 4, cat: 's1_stationary', de: 'Härteofen', en: 'Hardening furnace', scene: 'hardening_furnace' },
  { id: 12, parent: 10, code: 'hall_heating', org: 2, cat: 's1_stationary', de: 'Hallenheizung (Gas)', en: 'Hall heating (gas)', scene: 'boiler_house' },
  { id: 13, code: 'warehouse_heating', org: 8, cat: 's1_stationary', de: 'Heizung Lager', en: 'Warehouse heating', scene: 'warehouse' },
  { id: 14, code: 'emergency_generator', org: 2, cat: 's1_stationary', de: 'Notstromaggregat', en: 'Emergency generator', scene: 'emergency_generator' },
  // Scope 1 fugitive
  { id: 20, code: 'air_conditioning', org: 2, cat: 's1_fugitive', de: 'Klimaanlagen (Kältemittel)', en: 'Air conditioning (refrigerants)', scene: 'ac_units' },
  // Scope 1 mobile
  { id: 30, code: 'fleet', org: 1, cat: 's1_mobile', role: 'grouping', de: 'Fuhrpark', en: 'Vehicle fleet', scene: 'fleet' },
  { id: 31, parent: 30, code: 'fleet_cars', org: 1, cat: 's1_mobile', de: 'Pkw', en: 'Cars', scene: 'fleet_cars' },
  { id: 32, parent: 30, code: 'fleet_vans', org: 1, cat: 's1_mobile', de: 'Transporter', en: 'Vans', scene: 'fleet_vans' },
  { id: 33, parent: 30, code: 'forklifts', org: 8, cat: 's1_mobile', de: 'Gabelstapler', en: 'Forklifts', scene: 'forklifts' },
  // Scope 2
  { id: 40, code: 'electricity_plant', org: 2, cat: 's2_electricity', role: 'grouping', de: 'Strom Hauptwerk', en: 'Electricity main plant', scene: 'transformer' },
  { id: 41, parent: 40, code: 'machining', org: 3, cat: 's2_electricity', de: 'Zerspanung (CNC)', en: 'Machining (CNC)', scene: 'cnc_line' },
  { id: 42, parent: 40, code: 'compressed_air', org: 3, cat: 's2_electricity', de: 'Druckluft', en: 'Compressed air', scene: 'compressors' },
  { id: 43, parent: 40, code: 'extraction', org: 3, cat: 's2_electricity', de: 'Absaugung', en: 'Extraction', scene: 'extraction' },
  { id: 44, parent: 40, code: 'paint_line', org: 5, cat: 's2_electricity', de: 'Lackieranlage', en: 'Paint line', scene: 'paint_line' },
  { id: 45, parent: 40, code: 'charging_park', org: 7, cat: 's2_electricity', de: 'Ladepark (20 Ladepunkte)', en: 'Charging park (20 points)', scene: 'charging_park' },
  { id: 46, parent: 40, code: 'heat_pump', org: 2, cat: 's2_electricity', de: 'Wärmepumpe Halle', en: 'Hall heat pump', scene: 'heat_pump', activeFrom: '2026-01-01' },
  { id: 47, code: 'electricity_warehouse', org: 8, cat: 's2_electricity', de: 'Strom Lager', en: 'Electricity warehouse', scene: 'warehouse' },
  { id: 50, code: 'pv_roof', org: 3, cat: null, role: 'generator', de: 'PV-Anlage Dach', en: 'Rooftop PV', scene: 'roof_pv' },
  // Scope 3
  { id: 60, code: 'purchased_goods', org: 1, cat: 's3_c01', role: 'grouping', de: 'Eingekaufte Waren', en: 'Purchased goods', scene: 'goods_in' },
  { id: 61, parent: 60, code: 'steel', org: 1, cat: 's3_c01', de: 'Stahl', en: 'Steel' },
  { id: 62, parent: 60, code: 'aluminium', org: 1, cat: 's3_c01', de: 'Aluminium', en: 'Aluminium' },
  { id: 63, parent: 60, code: 'paint', org: 1, cat: 's3_c01', de: 'Lacke', en: 'Paints' },
  { id: 64, parent: 60, code: 'packaging', org: 1, cat: 's3_c01', de: 'Verpackung', en: 'Packaging' },
  { id: 70, code: 'inbound_transport', org: 1, cat: 's3_c04', de: 'Anlieferung', en: 'Inbound transport', scene: 'trucks_in' },
  { id: 71, code: 'waste', org: 1, cat: 's3_c05', de: 'Abfall', en: 'Waste', scene: 'waste_yard' },
  { id: 72, code: 'business_travel', org: 1, cat: 's3_c06', de: 'Geschäftsreisen', en: 'Business travel' },
  { id: 73, code: 'commuting', org: 1, cat: 's3_c07', de: 'Pendeln', en: 'Employee commuting', scene: 'car_park' },
  { id: 74, code: 'outbound_transport', org: 1, cat: 's3_c09', de: 'Auslieferung', en: 'Outbound transport', scene: 'trucks_out' },
  { id: 75, code: 'end_of_life', org: 1, cat: 's3_c12', de: 'Entsorgung verkaufter Teile', en: 'End of life of sold parts' },
];

// ---------------------------------------------------------------------------
// Data streams. part: code of the parent stream (sub-meter, contained in parent).
// ---------------------------------------------------------------------------
export const STREAMS = [
  // gas, main meter monthly (invoice), sub-meters daily
  { code: 'gas_main', src: 'gas_supply', type: 'natural_gas', unit: 'kWh', origin: 'invoice', res: 'month', desc: 'Gaszähler Hauptwerk, Monatsrechnung (kWh Brennwert)' },
  { code: 'gas_furnace', src: 'hardening_furnace', type: 'natural_gas', unit: 'kWh', origin: 'meter', res: 'day', part: 'gas_main', desc: 'Unterzähler Härteofen' },
  { code: 'gas_heating', src: 'hall_heating', type: 'natural_gas', unit: 'kWh', origin: 'meter', res: 'day', part: 'gas_main', desc: 'Unterzähler Heizkessel' },
  { code: 'gas_warehouse', src: 'warehouse_heating', type: 'natural_gas', unit: 'kWh', origin: 'invoice', res: 'month', desc: 'Gaszähler Lager, Monatsrechnung' },
  { code: 'diesel_generator', src: 'emergency_generator', type: 'diesel', unit: 'l', origin: 'logbook', res: 'month', desc: 'Betriebsbuch Probeläufe' },
  { code: 'refrigerant_r410a', src: 'air_conditioning', type: 'refrigerant_r410a', unit: 'kg', origin: 'logbook', res: 'day', desc: 'Wartungsprotokoll Nachfüllmengen R410A' },
  { code: 'refrigerant_r32', src: 'air_conditioning', type: 'refrigerant_r32', unit: 'kg', origin: 'logbook', res: 'day', desc: 'Wartungsprotokoll Nachfüllmengen R32' },
  { code: 'fuel_cars_diesel', src: 'fleet_cars', type: 'diesel', unit: 'l', origin: 'invoice', res: 'month', desc: 'Tankkarten Pkw Diesel' },
  { code: 'fuel_cars_petrol', src: 'fleet_cars', type: 'petrol', unit: 'l', origin: 'invoice', res: 'month', desc: 'Tankkarten Pkw Benzin' },
  { code: 'fuel_vans_diesel', src: 'fleet_vans', type: 'diesel', unit: 'l', origin: 'invoice', res: 'month', desc: 'Tankkarten Transporter' },
  { code: 'lpg_forklifts', src: 'forklifts', type: 'lpg', unit: 'kg', origin: 'invoice', res: 'month', desc: 'Flüssiggas-Flaschen Stapler' },
  // electricity main plant, hourly
  { code: 'el_grid_import', src: 'electricity_plant', type: 'electricity_grid', unit: 'kWh', origin: 'meter', res: 'hour', desc: 'Netzbezug am Übergabezähler (Basis für Scope 2)' },
  { code: 'el_consumption', src: 'electricity_plant', type: 'electricity_consumption', unit: 'kWh', origin: 'derived', res: 'hour', desc: 'Gesamtverbrauch = Netzbezug + PV-Eigenverbrauch (Bezugsgröße der Unterzähler)' },
  { code: 'el_machining', src: 'machining', type: 'electricity_consumption', unit: 'kWh', origin: 'meter', res: 'hour', part: 'el_consumption', desc: 'Unterzähler Zerspanung' },
  { code: 'el_compressed_air', src: 'compressed_air', type: 'electricity_consumption', unit: 'kWh', origin: 'meter', res: 'hour', part: 'el_consumption', desc: 'Unterzähler Kompressoren' },
  { code: 'el_extraction', src: 'extraction', type: 'electricity_consumption', unit: 'kWh', origin: 'meter', res: 'hour', part: 'el_consumption', desc: 'Unterzähler Absaugung' },
  { code: 'el_paint_line', src: 'paint_line', type: 'electricity_consumption', unit: 'kWh', origin: 'meter', res: 'hour', part: 'el_consumption', desc: 'Unterzähler Lackieranlage' },
  { code: 'el_charging_park', src: 'charging_park', type: 'electricity_consumption', unit: 'kWh', origin: 'meter', res: 'hour', part: 'el_consumption', desc: 'Unterzähler Ladepark (später OCPP)' },
  { code: 'el_heat_pump', src: 'heat_pump', type: 'electricity_consumption', unit: 'kWh', origin: 'meter', res: 'hour', part: 'el_consumption', desc: 'Unterzähler Wärmepumpe (ab 2026)' },
  { code: 'pv_generation', src: 'pv_roof', type: 'electricity_pv', unit: 'kWh', origin: 'meter', res: 'hour', desc: 'PV-Erzeugungszähler' },
  { code: 'pv_feed_in', src: 'pv_roof', type: 'electricity_pv_feed_in', unit: 'kWh', origin: 'meter', res: 'hour', desc: 'Einspeisung ins Netz' },
  { code: 'el_warehouse', src: 'electricity_warehouse', type: 'electricity_grid', unit: 'kWh', origin: 'invoice', res: 'month', desc: 'Stromrechnung Lager' },
  // Scope 3
  { code: 'purchase_steel', src: 'steel', type: 'steel_purchased', unit: 't', origin: 'invoice', res: 'month', desc: 'Wareneingang Stahl (Stangen, Schmiederohlinge), je Lieferant' },
  { code: 'purchase_aluminium', src: 'aluminium', type: 'aluminium_purchased', unit: 't', origin: 'invoice', res: 'month', desc: 'Wareneingang Aluminium' },
  { code: 'purchase_paint', src: 'paint', type: 'paint_purchased', unit: 't', origin: 'invoice', res: 'month', desc: 'Wareneingang Lacke und Verdünner' },
  { code: 'purchase_packaging', src: 'packaging', type: 'packaging_purchased', unit: 't', origin: 'invoice', res: 'month', desc: 'Wareneingang Verpackung (Holz, Karton)' },
  { code: 'tkm_inbound', src: 'inbound_transport', type: 'tkm_road', unit: 'tkm', origin: 'derived', res: 'month', desc: 'Gewicht x Entfernung je Lieferant (Lkw)' },
  { code: 'waste_mixed', src: 'waste', type: 'waste_mixed', unit: 't', origin: 'invoice', res: 'month', desc: 'Gewerbeabfall' },
  { code: 'waste_hazardous', src: 'waste', type: 'waste_hazardous', unit: 't', origin: 'invoice', res: 'month', desc: 'Emulsionen, Lackschlamm, Öle' },
  { code: 'waste_metal_scrap', src: 'waste', type: 'waste_metal_scrap', unit: 't', origin: 'invoice', res: 'month', desc: 'Späne und Schrott (Recycling)' },
  { code: 'travel_car', src: 'business_travel', type: 'business_travel_car', unit: 'km', origin: 'invoice', res: 'month', desc: 'Reisekosten Privat-Pkw und Mietwagen' },
  { code: 'travel_rail', src: 'business_travel', type: 'business_travel_rail', unit: 'pkm', origin: 'invoice', res: 'month', desc: 'Bahnreisen' },
  { code: 'travel_air', src: 'business_travel', type: 'business_travel_air', unit: 'pkm', origin: 'invoice', res: 'month', desc: 'Flugreisen' },
  { code: 'commuting_car', src: 'commuting', type: 'commuting_car', unit: 'pkm', origin: 'survey', res: 'year', desc: 'Pendlerumfrage, hochgerechnet' },
  { code: 'commuting_public', src: 'commuting', type: 'commuting_public', unit: 'pkm', origin: 'survey', res: 'year', desc: 'Pendlerumfrage, hochgerechnet' },
  { code: 'tkm_outbound', src: 'outbound_transport', type: 'tkm_road', unit: 'tkm', origin: 'derived', res: 'month', desc: 'Gewicht x Entfernung je Kunde (Lkw)' },
  { code: 'eol_products', src: 'end_of_life', type: 'eol_steel_products', unit: 't', origin: 'derived', res: 'year', desc: 'Verkaufte Teile = Produktionsmenge' },
];

// ---------------------------------------------------------------------------
// Contracts and prices (net, without VAT; fuel prices without the BEHG share,
// the carbon price is calculated separately)
// ---------------------------------------------------------------------------
export const CONTRACTS = [
  { id: 1, carrier: 'electricity', supplier: 'Stadtwerke Musterstadt', product: 'Industriestrom Basis', from: '2023-01-01', to: '2025-01-01', renewable: 0.52, factor: 0.372, cert: 'none', certMwh: null },
  { id: 2, carrier: 'electricity', supplier: 'Stadtwerke Musterstadt', product: 'Industriestrom Grün (Herkunftsnachweise)', from: '2025-01-01', to: null, renewable: 1, factor: 0, cert: 'GO', certMwh: 9000 },
  { id: 3, carrier: 'natural_gas', supplier: 'Gaswerke Süd', product: 'Erdgas Industrie', from: '2023-01-01', to: null, renewable: 0, factor: null, cert: 'none', certMwh: null },
];

// per t in year 2023..2026, used for spend_eur and as material prices (Scope 3 Kat. 1)
export const MATERIAL_PRICE_EUR_PER_T = {
  steel: [1480, 1350, 1290, 1310],
  aluminium: [3100, 2900, 2950, 3050],
  paint: [6400, 6600, 6700, 6750],
  packaging: [480, 450, 440, 445],
};

// value per year 2023..2026
export const PRICES = [
  { kind: 'energy_work', type: 'electricity_grid', contract: 1, unit: 'kWh', v: [0.215, 0.175, null, null], note: '2023 mit Strompreisbremse' },
  { kind: 'energy_work', type: 'electricity_grid', contract: 2, unit: 'kWh', v: [null, null, 0.164, 0.157], note: 'inkl. Aufpreis Herkunftsnachweise' },
  { kind: 'grid_fee', type: 'electricity_grid', unit: 'kWh', v: [0.031, 0.038, 0.040, 0.036] },
  { kind: 'energy_capacity', type: 'electricity_grid', unit: 'kW', v: [96, 112, 118, 108], note: 'Leistungspreis je kW Jahreshöchstlast' },
  { kind: 'fuel', type: 'natural_gas', contract: 3, unit: 'kWh', v: [0.071, 0.047, 0.043, 0.040], note: 'ohne CO2-Preis-Anteil' },
  { kind: 'fuel', type: 'diesel', unit: 'l', v: [1.42, 1.38, 1.33, 1.31], note: 'netto, ohne CO2-Preis-Anteil' },
  { kind: 'fuel', type: 'petrol', unit: 'l', v: [1.48, 1.45, 1.40, 1.38], note: 'netto, ohne CO2-Preis-Anteil' },
  { kind: 'fuel', type: 'lpg', unit: 'kg', v: [1.10, 1.05, 1.02, 1.00], note: 'netto, ohne CO2-Preis-Anteil' },
  { kind: 'feed_in', type: 'electricity_pv_feed_in', unit: 'kWh', v: [0.068, 0.064, 0.061, 0.058], note: 'Direktvermarktung, Erlös' },
  { kind: 'carbon_behg', type: null, unit: 't', v: [30, 45, 55, 60], note: 'BEHG Festpreis; 2026 Korridor 55 bis 65 €/t, Annahme 60' },
  // Scope 3 (2026-12-10, fictional but plausible): purchases and services as quantity × unit price.
  // Commuting (paid by employees) and end of life of sold products have no company costs.
  { kind: 'material', type: 'steel_purchased', unit: 't', v: MATERIAL_PRICE_EUR_PER_T.steel, note: 'Durchschnittspreis Stabstahl und Schmiederohlinge' },
  { kind: 'material', type: 'aluminium_purchased', unit: 't', v: MATERIAL_PRICE_EUR_PER_T.aluminium },
  { kind: 'material', type: 'paint_purchased', unit: 't', v: MATERIAL_PRICE_EUR_PER_T.paint, note: 'Lacke und Verdünner' },
  { kind: 'material', type: 'packaging_purchased', unit: 't', v: MATERIAL_PRICE_EUR_PER_T.packaging, note: 'Holz und Karton' },
  { kind: 'freight', type: 'tkm_road', unit: 'tkm', v: [0.105, 0.113, 0.116, 0.118], note: 'Lkw-Komplettladung inkl. Maut (CO2-Maut ab 12/2023)' },
  { kind: 'travel', type: 'business_travel_car', unit: 'km', v: [0.30, 0.30, 0.30, 0.30], note: 'Kilometergeld Dienstreise' },
  { kind: 'travel', type: 'business_travel_rail', unit: 'pkm', v: [0.11, 0.115, 0.12, 0.125] },
  { kind: 'travel', type: 'business_travel_air', unit: 'pkm', v: [0.14, 0.15, 0.155, 0.16] },
  { kind: 'waste_disposal', type: 'waste_mixed', unit: 't', v: [165, 172, 178, 185], note: 'Gewerbeabfall inkl. Behälter und Abholung' },
  { kind: 'waste_disposal', type: 'waste_hazardous', unit: 't', v: [420, 440, 455, 470], note: 'Emulsionen, Lackschlamm, Öle' },
  { kind: 'scrap_revenue', type: 'waste_metal_scrap', unit: 't', v: [310, 290, 280, 285], note: 'Erlös Späne und Schrott' },
];

// ---------------------------------------------------------------------------
// Measures (done and planned) and the "Plan 2030" scenario.
// Uniform effect format (AP18, packages/core/src/scenario.ts): each effect changes
// one data stream per full year: relative (% of the reference year), absolute
// (quantity per year) or supplier_share. opex = running costs WITHOUT energy and
// CO2 costs (those follow from the effects). Implemented measures are already in
// the actual data; their effects describe what they changed and are only used to
// switch them off ("what if we had not done it?", decision 2026-12-10).
// ---------------------------------------------------------------------------
export const MEASURES = [
  { id: 1, key: 'pv_extension_2024', src: 'pv_roof', start: 2024, capex: 520000, opex: 5000, life: 25, done: true, story: { stream: 'pv_generation', kwp_from: 400, kwp_to: 950 },
    effects: [
      { streamCode: 'pv_generation', change: { kind: 'absolute', quantity: 530000, unitCode: 'kWh' }, sourceCode: 'pv_roof', noteKey: 'measure_note.pv_ext_yield' },
      { streamCode: 'el_grid_import', change: { kind: 'absolute', quantity: -470000, unitCode: 'kWh' }, sourceCode: 'pv_roof', noteKey: 'measure_note.pv_ext_self' },
      { streamCode: 'pv_feed_in', change: { kind: 'absolute', quantity: 60000, unitCode: 'kWh' }, sourceCode: 'pv_roof' },
    ], de: 'PV-Erweiterung Dach auf 950 kWp', en: 'Rooftop PV extended to 950 kWp' },
  { id: 2, key: 'green_power_2025', src: 'electricity_plant', start: 2025, capex: 0, opex: 18000, life: 1, done: true, story: { contract: 'Industriestrom Grün', market_factor: 0 },
    effects: [{ streamCode: 'el_grid_import', change: { kind: 'market_factor', withKgPerKwh: 0, withoutKgPerKwh: 0.372 }, sourceCode: 'electricity_plant', noteKey: 'measure_note.green_power' }], de: 'Ökostrom mit Herkunftsnachweisen', en: 'Green power with guarantees of origin' },
  { id: 3, key: 'fleet_ev_2024_2026', src: 'fleet_cars', start: 2024, capex: 60000, opex: -6000, life: 6, done: true, story: { cars_electric_from: 4, cars_electric_to: 14 },
    effects: [
      { streamCode: 'fuel_cars_diesel', change: { kind: 'absolute', quantity: -15200, unitCode: 'l' }, sourceCode: 'fleet_cars', noteKey: 'measure_note.fleet_stage1' },
      { streamCode: 'fuel_cars_petrol', change: { kind: 'absolute', quantity: -7500, unitCode: 'l' }, sourceCode: 'fleet_cars' },
      { streamCode: 'el_grid_import', change: { kind: 'absolute', quantity: 68000, unitCode: 'kWh' }, sourceCode: 'charging_park', noteKey: 'measure_note.ev_consumption' },
    ], de: 'Pkw-Flotte auf E-Autos umstellen (Stufe 1)', en: 'Fleet switch to electric cars (stage 1)' },
  { id: 4, key: 'heat_pump_2026', src: 'hall_heating', start: 2026, capex: 680000, opex: 4000, life: 20, done: true, story: { stream: 'gas_heating', change_pct: -75, add_stream: 'el_heat_pump' },
    effects: [
      { streamCode: 'gas_heating', change: { kind: 'absolute', quantity: -1300000, unitCode: 'kWh' }, sourceCode: 'hall_heating', noteKey: 'measure_note.heat_pump' },
      { streamCode: 'el_grid_import', change: { kind: 'absolute', quantity: 403000, unitCode: 'kWh' }, sourceCode: 'heat_pump' },
    ], de: 'Wärmepumpe für die Hallenheizung', en: 'Heat pump for hall heating' },
  { id: 5, key: 'burner_optimisation_2026', src: 'hardening_furnace', start: 2026, capex: 140000, opex: 2000, life: 12, done: true, story: { stream: 'gas_furnace', change_pct: -8 },
    effects: [{ streamCode: 'gas_furnace', change: { kind: 'absolute', quantity: -810000, unitCode: 'kWh' }, sourceCode: 'hardening_furnace', noteKey: 'measure_note.burner' }], de: 'Brenneroptimierung Härteofen', en: 'Hardening furnace burner optimisation' },
  {
    id: 6, key: 'compressed_air_leaks_2027', src: 'compressed_air', start: 2027, capex: 45000, opex: 3000, life: 5, done: false,
    effects: [{ streamCode: 'el_grid_import', change: { kind: 'absolute', quantity: -180000, unitCode: 'kWh' }, sourceCode: 'compressed_air', noteKey: 'measure_note.leaks' }],
    de: 'Druckluft-Leckagen beseitigen', en: 'Fix compressed air leaks',
  },
  {
    id: 7, key: 'pv_carport_2027', src: 'pv_roof', start: 2027, capex: 690000, opex: 6000, life: 25, done: false,
    // 600 kWp × 950 kWh/kWp = 570 MWh; 80 % self-consumed (2026: 89 % with 950 kWp), 20 % fed in
    effects: [
      { streamCode: 'pv_generation', change: { kind: 'absolute', quantity: 570000, unitCode: 'kWh' }, sourceCode: 'pv_roof', noteKey: 'measure_note.pv_yield' },
      { streamCode: 'el_grid_import', change: { kind: 'absolute', quantity: -456000, unitCode: 'kWh' }, sourceCode: 'pv_roof', noteKey: 'measure_note.pv_self_consumption' },
      { streamCode: 'pv_feed_in', change: { kind: 'absolute', quantity: 114000, unitCode: 'kWh' }, sourceCode: 'pv_roof', noteKey: 'measure_note.pv_feed_in' },
    ],
    de: 'PV-Carport über dem Ladepark (600 kWp)', en: 'PV carport above charging park (600 kWp)',
  },
  {
    id: 8, key: 'low_carbon_steel_2027', src: 'steel', start: 2027, capex: 0, opex: 160000, life: 1, done: false,
    effects: [{ streamCode: 'purchase_steel', change: { kind: 'supplier_share', supplierRef: 'supplier.stahlwerk_nord', share: 0.6 }, sourceCode: 'steel', noteKey: 'measure_note.steel_premium' }],
    de: 'Mehr CO2-armer Stahl (60 % Anteil)', en: 'More low-carbon steel (60 % share)',
  },
  {
    id: 9, key: 'fleet_full_ev_2028', src: 'fleet', start: 2028, capex: 180000, opex: -8000, life: 6, done: false,
    // cars about 200,000 km × 0.2 kWh/km, 4 of 6 vans about 120,000 km × 0.3 kWh/km
    effects: [
      { streamCode: 'fuel_cars_diesel', change: { kind: 'relative', pct: -100 }, sourceCode: 'fleet_cars' },
      { streamCode: 'fuel_cars_petrol', change: { kind: 'relative', pct: -100 }, sourceCode: 'fleet_cars' },
      { streamCode: 'fuel_vans_diesel', change: { kind: 'relative', pct: -66.7 }, sourceCode: 'fleet_vans' },
      { streamCode: 'el_grid_import', change: { kind: 'absolute', quantity: 76000, unitCode: 'kWh' }, sourceCode: 'charging_park', noteKey: 'measure_note.ev_consumption' },
    ],
    de: 'Restliche Pkw und 4 Transporter elektrisch', en: 'Remaining cars and 4 vans electric',
  },
  {
    id: 10, key: 'furnace_hybrid_2029', src: 'hardening_furnace', start: 2029, capex: 2400000, opex: 20000, life: 20, done: false,
    // 60 % of the furnace gas (about 5.7 GWh Hs) replaced; gas firing about 55 % efficient, electric heating about 90 %
    // -> about 3.4 GWh electricity (AP18: earlier 5.2 GWh were too high)
    effects: [
      { streamCode: 'gas_furnace', change: { kind: 'relative', pct: -60 }, sourceCode: 'hardening_furnace' },
      { streamCode: 'el_grid_import', change: { kind: 'absolute', quantity: 3400000, unitCode: 'kWh' }, sourceCode: 'hardening_furnace', noteKey: 'measure_note.furnace_electric' },
    ],
    de: 'Hybrid-Härteofen (Strom statt Gas, 60 %)', en: 'Hybrid hardening furnace (60 % electric)',
  },
  {
    id: 11, key: 'drives_efficiency_2027', src: 'machining', start: 2027, capex: 320000, opex: 0, life: 10, done: false,
    effects: [{ streamCode: 'el_grid_import', change: { kind: 'absolute', quantity: -700000, unitCode: 'kWh' }, sourceCode: 'machining', noteKey: 'measure_note.drives' }],
    de: 'Effizienzpaket Antriebe und Standby (Zerspanung)', en: 'Efficiency package drives and standby (machining)',
  },
  {
    id: 12, key: 'furnace_heat_recovery_2027', src: 'hardening_furnace', start: 2027, capex: 380000, opex: 3000, life: 15, done: false,
    effects: [{ streamCode: 'gas_furnace', change: { kind: 'absolute', quantity: -1200000, unitCode: 'kWh' }, sourceCode: 'hardening_furnace', noteKey: 'measure_note.recuperator' }],
    de: 'Rekuperatorbrenner Härteofen (Abwärme nutzen)', en: 'Recuperative burners hardening furnace (heat recovery)',
  },
  {
    id: 13, key: 'pv_park_direct_line_2028', src: 'pv_roof', start: 2028, capex: 5550000, opex: 60000, life: 25, done: false,
    // 5 MWp ground-mounted PV next to the plant with a direct line and a 5 MWh battery
    effects: [
      { streamCode: 'pv_generation', change: { kind: 'absolute', quantity: 5000000, unitCode: 'kWh' }, sourceCode: 'pv_roof', noteKey: 'measure_note.pv_park_yield' },
      { streamCode: 'el_grid_import', change: { kind: 'absolute', quantity: -3750000, unitCode: 'kWh' }, sourceCode: 'pv_roof', noteKey: 'measure_note.pv_park_self_consumption' },
      { streamCode: 'pv_feed_in', change: { kind: 'absolute', quantity: 1250000, unitCode: 'kWh' }, sourceCode: 'pv_roof', noteKey: 'measure_note.pv_feed_in_park' },
    ],
    de: 'Solarpark 5 MWp mit Direktleitung und Speicher', en: 'Solar park 5 MWp with direct line and battery',
  },
];

// Assumptions behind measure effects, shown in the derivation (info button)
export const MEASURE_NOTES = {
  leaks: { de: 'Annahme: Leckage-Ortung spart rund 20 % der Kompressor-Arbeit', en: 'Assumption: leak detection saves about 20 % of compressor work' },
  pv_yield: { de: 'Annahme: 950 kWh je kWp und Jahr', en: 'Assumption: 950 kWh per kWp and year' },
  pv_self_consumption: { de: 'Annahme: 80 % Eigenverbrauch (2026: 89 %)', en: 'Assumption: 80 % self-consumption (2026: 89 %)' },
  pv_feed_in: { de: 'Annahme: 20 % werden eingespeist', en: 'Assumption: 20 % fed into the grid' },
  steel_premium: { de: 'Mehrpreis CO2-armer Stahl als laufende Kosten', en: 'Premium for low-carbon steel as running cost' },
  ev_consumption: { de: 'Annahme: Pkw 0,2 kWh/km, Transporter 0,3 kWh/km', en: 'Assumption: cars 0.2 kWh/km, vans 0.3 kWh/km' },
  pv_ext_yield: { de: '550 kWp mehr × rund 960 kWh je kWp (Ertrag 2026)', en: '550 kWp more × about 960 kWh per kWp (yield 2026)' },
  pv_ext_self: { de: 'Annahme: 89 % Eigenverbrauch wie 2026', en: 'Assumption: 89 % self-consumption as in 2026' },
  green_power: { de: 'Ohne Ökostrom gälte der Lieferantenwert des Graustrom-Vertrags (0,372 kg/kWh)', en: 'Without green power the supplier value of the grey power contract would apply (0.372 kg/kWh)' },
  fleet_stage1: { de: '10 Diesel- und 4 Benzin-Pkw ersetzt, Verbrauch je Auto wie 2026', en: '10 diesel and 4 petrol cars replaced, consumption per car as in 2026' },
  heat_pump: { de: '75 % der Hallenheizung; Gas 2025 rund 1,7 GWh, Wärmepumpe 2026 rund 0,4 GWh Strom', en: '75 % of hall heating; gas 2025 about 1.7 GWh, heat pump 2026 about 0.4 GWh electricity' },
  burner: { de: '8 % des Ofengases, volles Jahr (2026 erst ab März)', en: '8 % of furnace gas, full year (2026 only from March)' },
  drives: { de: 'Annahme: Frequenzumrichter, Standby-Abschaltung, effiziente Pumpen sparen rund 6 % des Stroms', en: 'Assumption: variable speed drives, standby shutdown and efficient pumps save about 6 % of electricity' },
  recuperator: { de: 'Annahme: Rekuperatorbrenner sparen rund 13 % des Ofengases', en: 'Assumption: recuperative burners save about 13 % of furnace gas' },
  pv_park_yield: { de: 'Annahme: 1.000 kWh je kWp (Freifläche)', en: 'Assumption: 1,000 kWh per kWp (ground-mounted)' },
  pv_park_self_consumption: { de: 'Annahme: 75 % Eigenverbrauch dank 5-MWh-Speicher; Direktleitung zählt physisch (standortbasiert)', en: 'Assumption: 75 % self-consumption thanks to a 5 MWh battery; the direct line counts physically (location-based)' },
  pv_feed_in_park: { de: 'Annahme: 25 % werden eingespeist', en: 'Assumption: 25 % fed into the grid' },
  furnace_electric: { de: 'Annahme: Gasbeheizung 55 %, elektrisch 90 % Wirkungsgrad', en: 'Assumption: gas firing 55 %, electric 90 % efficiency' },
};

export const SCENARIOS = [
  { id: 1, key: 'scenario.actual', measures: [1, 2, 3, 4, 5], de: 'Umgesetzte Maßnahmen', en: 'Measures implemented' },
  { id: 2, key: 'scenario.plan_2030', measures: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], de: 'Plan 2030', en: 'Plan 2030' },
  // AP18 decision 2026-12-10: show the gap of Plan 2030 and let the presenter close it with additional measures
  { id: 3, key: 'scenario.plan_2030_plus', measures: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], de: 'Plan 2030 plus Zusatzmaßnahmen', en: 'Plan 2030 plus additional measures' },
];

export const TARGETS = [
  { id: 1, key: 'target.s12_2030', scopes: '1,2', base: 2023, year: 2030, pct: 42, de: 'Scope 1+2 minus 42 % bis 2030', en: 'Scope 1+2 minus 42 % by 2030' },
  { id: 2, key: 'target.s3_2030', scopes: '3', base: 2023, year: 2030, pct: 25, de: 'Scope 3 minus 25 % bis 2030', en: 'Scope 3 minus 25 % by 2030' },
];
