// Reads everything the calculation core needs for one reporting year from a
// company database (node:sqlite). Plain SELECTs, no calculation here.

/** Latest config set's values as an object (key -> parsed JSON). */
export function readConfig(db, configSetId) {
  const id = configSetId ?? db.prepare('SELECT max(id) AS id FROM config_set').get().id;
  const out = { configSetId: id };
  for (const r of db.prepare('SELECT key, value_json FROM config_value WHERE config_set_id = ?').all(id)) out[r.key] = JSON.parse(r.value_json);
  return out;
}

const bool = (v) => v === 1 || v === true;

/**
 * Builds the CalculationInput (see packages/core/src/model.ts).
 * Factor sets come from config `factor_sets_by_year`; adjustments are the
 * approved ones valid in the year (table factor_adjustment, migration 0004).
 */
export function loadInput(db, year, { configSetId, scenarioPrices = false } = {}) {
  const cfg = readConfig(db, configSetId);
  const pinned = cfg.factor_sets_by_year?.[String(year)];
  if (!pinned) throw new Error(`factor_sets_by_year enthält kein Jahr ${year}`);
  const setStmt = db.prepare('SELECT id, publisher, title, version, url, license, reference_year AS referenceYear FROM factor_set WHERE publisher = ? AND version = ?');
  const factorSets = pinned.map(([publisher, version]) => {
    const s = setStmt.get(publisher, version);
    if (!s) throw new Error(`Faktor-Satz ${publisher} ${version} ist nicht importiert`);
    return { ...s };
  });
  const setIds = factorSets.map((s) => s.id);
  const hasTable = (name) => !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name);

  const all = (sql, ...p) => db.prepare(sql).all(...p).map((r) => ({ ...r }));
  return {
    configSetId: cfg.configSetId,
    input: {
      reportingYear: year,
      config: {
        gwpSet: cfg.gwp_set ?? 'AR6',
        timeZone: cfg.time_zone ?? 'Europe/Berlin',
        scope2TotalMethod: cfg.scope2_total_method ?? 'location',
        internalCarbonPriceEurPerT: cfg.internal_carbon_price_eur_per_t ?? 0,
        aviationRfiMultiplier: cfg.aviation_rfi_multiplier ?? 1,
        aviationActivityTypes: cfg.aviation_activity_types ?? ['business_travel_air'],
        useScenarioPrices: scenarioPrices,
      },
      units: all('SELECT code, dimension, to_base_factor AS toBaseFactor FROM unit'),
      gwpValues: all('SELECT gwp_set AS gwpSet, gas, value FROM gwp_value'),
      refrigerantComponents: hasTable('refrigerant_component')
        ? all('SELECT blend, component, mass_share AS massShare, source_ref AS sourceRef FROM refrigerant_component')
        : [],
      orgUnits: all('SELECT id, parent_id AS parentId, code, name_key AS nameKey, country FROM org_unit ORDER BY id'),
      categories: all('SELECT code, scope, scope3_category_no AS scope3CategoryNo, name_key AS nameKey, sort_order AS sortOrder FROM ghg_category'),
      sources: all(`SELECT id, parent_id AS parentId, org_unit_id AS orgUnitId, ghg_category_code AS ghgCategoryCode, code,
                           name_key AS nameKey, role, sort_order AS sortOrder FROM emission_source ORDER BY id`),
      streams: all(`SELECT id, source_id AS sourceId, code, activity_type AS activityType, unit_code AS unitCode,
                           origin_kind AS originKind, resolution, part_of_stream_id AS partOfStreamId FROM data_stream ORDER BY id`),
      records: all(
        `SELECT id, stream_id AS streamId, period_start AS periodStart, period_end AS periodEnd, quantity, unit_code AS unitCode,
                data_quality AS dataQuality, spend_eur AS spendEur, supplier_ref AS supplierRef
         FROM activity_record
         WHERE superseded_by IS NULL AND period_end > ? AND period_start < ?
         ORDER BY id`,
        `${year - 1}-12-30T00:00:00Z`,
        `${year + 1}-01-02T00:00:00Z`,
      ),
      factorSets,
      factors: all(
        `SELECT id, factor_set_id AS factorSetId, code, activity_type AS activityType, region, valid_year AS validYear, gas,
                gas_detail AS gasDetail, value, per_unit_code AS perUnitCode, boundary, scope2_method AS scope2Method,
                gwp_basis AS gwpBasis, source_ref AS sourceRef, note
         FROM emission_factor WHERE factor_set_id IN (${setIds.map(() => '?').join(',')}) ORDER BY id`,
        ...setIds,
      ),
      adjustments: hasTable('factor_adjustment')
        ? all(
            `SELECT id, factor_code AS factorCode, boundary, scope2_method AS scope2Method, supplier_ref AS supplierRef,
                    valid_from_year AS validFromYear, valid_to_year AS validToYear, gas, gas_detail AS gasDetail, value,
                    per_unit_code AS perUnitCode, gwp_basis AS gwpBasis, reason, evidence, created_by AS createdBy,
                    created_at AS createdAt, approved_by AS approvedBy, approved_at AS approvedAt
             FROM factor_adjustment
             WHERE status = 'approved' AND valid_from_year <= ? AND (valid_to_year IS NULL OR valid_to_year >= ?)
             ORDER BY id`,
            year,
            year,
          )
        : [],
      assignments: all(`SELECT id, stream_id AS streamId, factor_code AS factorCode, boundary, result_category_code AS resultCategoryCode,
                               scope2_method AS scope2Method, valid_from AS validFrom, valid_to AS validTo FROM factor_assignment ORDER BY id`),
      contracts: all(`SELECT id, org_unit_id AS orgUnitId, carrier, supplier, product, valid_from AS validFrom, valid_to AS validTo,
                             renewable_share AS renewableShare, supplier_factor_kg_per_kwh AS supplierFactorKgPerKwh,
                             certificate_type AS certificateType, certificate_mwh AS certificateMwh FROM energy_contract ORDER BY id`),
      prices: all(`SELECT id, kind, activity_type AS activityType, contract_id AS contractId, valid_from AS validFrom, valid_to AS validTo,
                          value_eur AS valueEur, per_unit_code AS perUnitCode, is_scenario AS isScenario, source_note AS sourceNote
                   FROM price ORDER BY id`).map((p) => ({ ...p, isScenario: bool(p.isScenario) })),
    },
  };
}
