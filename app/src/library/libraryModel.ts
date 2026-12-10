/**
 * Read model of the factor library screen (AP17): one row per factor code with
 * its current value, use and adjustments. Values come from the calculation
 * core (resolved factors of the latest year, factorVersions for the rest).
 */
import { factorVersions, type FactorVersion, type ResolvedFactor, type Scope2Method } from '@sustainability/core';
import type { AppData, LibraryCode, LibrarySet, StoredAdjustment } from '../data/appData';
import type { LocalAdjustment } from './adjustments';
import { latestYear } from './effectiveData';

export type LibraryFilter = 'all' | 'scope1' | 'scope2' | 'scope3' | 'adjusted' | 'funding';
export const LIBRARY_FILTERS: LibraryFilter[] = ['all', 'scope1', 'scope2', 'scope3', 'adjusted', 'funding'];

export interface LibraryRow {
  code: string;
  info: LibraryCode;
  scope: 1 | 2 | 3 | null;
  /** Only in the measure calculator (BAFA), never in the balance. */
  funding: boolean;
  /** Factors the latest year actually used (published, adjusted, fallback ...). */
  used: ResolvedFactor[];
  /** Value shown in the list: used value (largest share), else newest pinned version. */
  shownCo2ePerUnit: number | null;
  shownSet: LibrarySet | null;
  shownAdjusted: boolean;
  /** Active adjustments (database + kiosk, approved). */
  activeAdjustments: number;
  /** Open kiosk drafts. */
  drafts: number;
  /** kg CO2e of the latest year booked with this code. */
  co2eKg: number;
}

export interface Usage {
  sourceId: number;
  co2eKg: number;
  quantityInFactorUnit: number;
}

export function scopeOfCategory(code: string | null): 1 | 2 | 3 | null {
  if (!code) return null;
  return code.startsWith('s1') ? 1 : code.startsWith('s2') ? 2 : code.startsWith('s3') ? 3 : null;
}

export function buildRows(data: AppData, local: LocalAdjustment[], method: Scope2Method): LibraryRow[] {
  const year = latestYear(data);
  const yd = data.yearData.find((y) => y.year === year)!;
  const setById = new Map(data.library.sets.map((s) => [s.id, s]));
  const fundingSets = new Set(data.library.sets.filter((s) => s.purpose === 'funding').map((s) => s.id));
  const factorByKey = new Map(yd.output.factors.map((f) => [f.key, f]));
  const kgByCode = new Map<string, number>();
  const kgByKey = new Map<string, number>();
  for (const b of yd.output.emissions) {
    if (b.scope === 2 && b.scope2Method !== method) continue;
    const f = factorByKey.get(b.factorKey);
    if (!f) continue;
    kgByCode.set(f.code, (kgByCode.get(f.code) ?? 0) + b.co2eKg);
    kgByKey.set(f.key, (kgByKey.get(f.key) ?? 0) + b.co2eKg);
  }

  const codes = new Map(data.library.codes.map((c) => [c.code, c]));
  for (const f of data.library.factors)
    if (!codes.has(f.code))
      codes.set(f.code, { code: f.code, activityType: f.activityType, unit: f.perUnitCode, boundary: f.boundary, categoryCode: null, descriptionDe: '' });

  const rows: LibraryRow[] = [];
  for (const info of codes.values()) {
    const rowsOfCode = data.library.factors.filter((f) => f.code === info.code);
    if (rowsOfCode.length === 0) continue;
    const funding = rowsOfCode.every((f) => fundingSets.has(f.factorSetId));
    const used = yd.output.factors.filter((f) => f.code === info.code && f.provenance.kind !== 'contract');
    const main = [...used].sort((a, b) => (kgByKey.get(b.key) ?? 0) - (kgByKey.get(a.key) ?? 0))[0];
    let shownCo2ePerUnit: number | null = main?.co2ePerUnit ?? null;
    let shownSet: LibrarySet | null = main?.provenance.factorSetId != null ? (setById.get(main.provenance.factorSetId) ?? null) : null;
    if (!main) {
      const v = versionsOf(data, info.code)[0];
      shownCo2ePerUnit = v?.version.co2ePerUnit ?? null;
      shownSet = v?.set ?? null;
    }
    rows.push({
      code: info.code,
      info,
      scope: scopeOfCategory(info.categoryCode),
      funding,
      used,
      shownCo2ePerUnit,
      shownSet,
      shownAdjusted: main?.provenance.kind === 'adjusted',
      activeAdjustments:
        data.library.adjustments.filter((a) => a.factorCode === info.code && a.status === 'approved').length +
        local.filter((a) => a.factorCode === info.code && a.status === 'approved').length,
      drafts: local.filter((a) => a.factorCode === info.code && a.status === 'draft').length,
      co2eKg: kgByCode.get(info.code) ?? 0,
    });
  }
  const catOrder = new Map(yd.input.categories.map((c) => [c.code, c.sortOrder]));
  return rows.sort(
    (a, b) =>
      Number(a.funding) - Number(b.funding) ||
      (catOrder.get(a.info.categoryCode ?? '') ?? 999) - (catOrder.get(b.info.categoryCode ?? '') ?? 999) ||
      a.code.localeCompare(b.code),
  );
}

export function filterRows(rows: LibraryRow[], filter: LibraryFilter, query: string, label: (k: string) => string): LibraryRow[] {
  const q = query.trim().toLocaleLowerCase();
  return rows.filter((r) => {
    if (filter === 'funding' ? !r.funding : r.funding && filter !== 'all') return false;
    if (filter === 'scope1' && r.scope !== 1) return false;
    if (filter === 'scope2' && r.scope !== 2) return false;
    if (filter === 'scope3' && r.scope !== 3) return false;
    if (filter === 'adjusted' && r.activeAdjustments + r.drafts === 0) return false;
    if (!q) return true;
    return [label(`factor.${r.code}`), r.code, r.info.descriptionDe].some((s) => s.toLocaleLowerCase().includes(q));
  });
}

/** Every published version of a code with its set, newest first. */
export function versionsOf(data: AppData, code: string): { version: FactorVersion; set: LibrarySet | null }[] {
  const yd = data.yearData[data.yearData.length - 1]!;
  const setById = new Map(data.library.sets.map((s) => [s.id, s]));
  return factorVersions(code, data.library.factors, data.library.sets, yd.input.config.gwpSet, yd.input.gwpValues, yd.input.refrigerantComponents).map(
    (version) => ({ version, set: setById.get(version.factorSetId) ?? null }),
  );
}

/** CO2e of the latest year booked with this code, per source. */
export function usageOf(data: AppData, code: string, method: Scope2Method): Usage[] {
  const yd = data.yearData[data.yearData.length - 1]!;
  const factorByKey = new Map(yd.output.factors.map((f) => [f.key, f]));
  const out = new Map<number, Usage>();
  const firstGas = new Map(yd.output.factors.map((f) => [f.key, f.gases[0]?.key]));
  for (const b of yd.output.emissions) {
    if (b.scope === 2 && b.scope2Method !== method) continue;
    if (factorByKey.get(b.factorKey)?.code !== code) continue;
    const u = out.get(b.sourceId) ?? { sourceId: b.sourceId, co2eKg: 0, quantityInFactorUnit: 0 };
    u.co2eKg += b.co2eKg;
    if (b.gasKey === firstGas.get(b.factorKey)) u.quantityInFactorUnit += b.quantityInFactorUnit;
    out.set(b.sourceId, u);
  }
  return [...out.values()].sort((a, b) => b.co2eKg - a.co2eKg);
}

/** Suppliers that deliver streams booked with this code. */
export function suppliersOf(data: AppData, code: string): string[] {
  const yd = data.yearData[data.yearData.length - 1]!;
  const streams = new Set(yd.input.assignments.filter((a) => a.factorCode === code).map((a) => a.streamId));
  return [...new Set(data.library.suppliers.filter((s) => streams.has(s.streamId)).map((s) => s.supplierRef))].sort();
}

/** Database adjustments of a code (read-only in the kiosk). */
export function storedAdjustmentsOf(data: AppData, code: string): StoredAdjustment[] {
  return data.library.adjustments.filter((a) => a.factorCode === code);
}

/** Scope-2 method of the code's factor rows (needed so an adjustment matches the lookup). */
export function scope2MethodOf(data: AppData, code: string): Scope2Method | null {
  return data.library.factors.find((f) => f.code === code)?.scope2Method ?? null;
}
