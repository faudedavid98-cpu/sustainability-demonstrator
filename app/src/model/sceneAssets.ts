/**
 * Which emission sources belong to which object of the 3D plant, and which
 * labels show on which level. Node names and sources mirror the `extras` of
 * the scene (tools/scene/build-plant.mjs); a test checks they stay in sync.
 */

export interface SceneAsset {
  /** glTF node name = anchor name in assets/3d/plant.manifest.json. */
  anchor: string;
  /** Source codes (emission_source.code) represented by this object. */
  sources: string[];
  /** Label: a data key (source.*, org.*) or an app key (asset.*). */
  labelKey: string;
  /** Scope 3 objects at the scene edge are drawn as supply routes. */
  edge?: boolean;
}

export const SCENE_ASSETS: SceneAsset[] = [
  { anchor: 'hardening_furnace', sources: ['hardening_furnace'], labelKey: 'source.hardening_furnace' },
  { anchor: 'gas_station', sources: ['gas_supply'], labelKey: 'source.gas_supply' },
  { anchor: 'boiler_house', sources: ['hall_heating'], labelKey: 'source.hall_heating' },
  { anchor: 'emergency_generator', sources: ['emergency_generator'], labelKey: 'source.emergency_generator' },
  { anchor: 'ac_units', sources: ['air_conditioning'], labelKey: 'source.air_conditioning' },
  { anchor: 'fleet', sources: ['fleet'], labelKey: 'source.fleet' },
  { anchor: 'fleet_cars', sources: ['fleet_cars'], labelKey: 'source.fleet_cars' },
  { anchor: 'fleet_vans', sources: ['fleet_vans'], labelKey: 'source.fleet_vans' },
  { anchor: 'forklifts', sources: ['forklifts'], labelKey: 'source.forklifts' },
  { anchor: 'transformer', sources: ['electricity_plant'], labelKey: 'source.electricity_plant' },
  { anchor: 'cnc_line', sources: ['machining'], labelKey: 'source.machining' },
  { anchor: 'compressors', sources: ['compressed_air'], labelKey: 'source.compressed_air' },
  { anchor: 'extraction', sources: ['extraction'], labelKey: 'source.extraction' },
  { anchor: 'paint_line', sources: ['paint_line'], labelKey: 'source.paint_line' },
  { anchor: 'charging_park', sources: ['charging_park'], labelKey: 'source.charging_park' },
  { anchor: 'heat_pump', sources: ['heat_pump'], labelKey: 'source.heat_pump' },
  { anchor: 'warehouse', sources: ['warehouse_heating', 'electricity_warehouse'], labelKey: 'org.warehouse' },
  { anchor: 'trucks_in', sources: ['inbound_transport'], labelKey: 'source.inbound_transport' },
  { anchor: 'trucks_out', sources: ['outbound_transport'], labelKey: 'source.outbound_transport' },
  { anchor: 'goods_in', sources: ['purchased_goods'], labelKey: 'source.purchased_goods' },
  { anchor: 'waste_yard', sources: ['waste'], labelKey: 'source.waste' },
  { anchor: 'car_park', sources: ['commuting'], labelKey: 'source.commuting' },
  { anchor: 'supplier_steel', sources: ['steel'], labelKey: 'asset.supplier_steel', edge: true },
  { anchor: 'supplier_aluminium', sources: ['aluminium'], labelKey: 'asset.supplier_aluminium', edge: true },
  { anchor: 'customers', sources: ['outbound_transport', 'end_of_life'], labelKey: 'asset.customers', edge: true },
  { anchor: 'commuting_town', sources: ['commuting', 'business_travel'], labelKey: 'asset.commuting_town', edge: true },
];

/**
 * Labels per level. Chosen so that labels on one level do not overlap in
 * content (no object counted twice); the scope view shows the finer objects.
 */
export const LABEL_SETS: Record<'overview' | 'scope1' | 'scope2' | 'scope3' | 'attract', string[]> = {
  overview: [
    'hardening_furnace',
    'boiler_house',
    'transformer',
    'warehouse',
    'fleet',
    'trucks_in',
    'supplier_steel',
    'supplier_aluminium',
    'customers',
    'commuting_town',
  ],
  scope1: ['hardening_furnace', 'boiler_house', 'warehouse', 'emergency_generator', 'ac_units', 'fleet_cars', 'fleet_vans', 'forklifts'],
  scope2: ['cnc_line', 'compressors', 'extraction', 'paint_line', 'charging_park', 'heat_pump', 'warehouse'],
  scope3: ['supplier_steel', 'supplier_aluminium', 'trucks_in', 'waste_yard', 'customers', 'commuting_town'],
  /** Idle tour (Davids Wunsch 2026-12-10): only the most important places, t and € in turn. */
  attract: ['hardening_furnace', 'transformer', 'warehouse', 'supplier_steel', 'supplier_aluminium', 'customers'],
};

export const assetByAnchor = new Map(SCENE_ASSETS.map((a) => [a.anchor, a]));
