/**
 * Key statements of the idle tour (AP10, Davids Wahl 2026-12-10: honest, with
 * the target gap). Every number comes from the calculation core output in the
 * snapshot or from a live scenario run; nothing is typed in by hand.
 */
import type { ScenarioOutput } from '@sustainability/core';
import type { TextKey } from '../i18n/de';
import { findSourceNodes, type YearModel } from '../model/drill';

export interface Statement {
  /** Station id in plant.manifest.json (`attract`). */
  station: string;
  key: TextKey;
  /** Raw values; the overlay formats them per language. */
  params: Record<string, { kind: 'kg' | 'share' | 'year' | 'pct'; value: number }>;
  /** Optional second line. */
  subKey?: TextKey;
}

/** Furnace share of Scope 1 and 2 and whether it is the largest source there. */
function furnaceShare(model: YearModel): { share: number; largest: boolean } | null {
  const scopes = model.root.childIds.map((id) => model.nodes.get(id)!).filter((n) => n.scope === 1 || n.scope === 2);
  const s12 = scopes.reduce((s, n) => s + n.co2eKg, 0);
  if (s12 <= 0) return null;
  // consumers per source code, summed over Scope 1 and 2
  const bySource = new Map<string, number>();
  const walk = (id: string) => {
    const n = model.nodes.get(id)!;
    if (n.kind === 'source' && n.sourceCode && n.childIds.every((c) => model.nodes.get(c)!.kind === 'line')) {
      bySource.set(n.sourceCode, (bySource.get(n.sourceCode) ?? 0) + n.co2eKg);
      return;
    }
    for (const c of n.childIds) walk(c);
  };
  for (const s of scopes) walk(s.id);
  const furnace = scopes.flatMap((s) => findSourceNodes(model.nodes, s, new Set(['hardening_furnace']))).reduce((s, n) => s + n.co2eKg, 0);
  if (furnace <= 0) return null;
  const max = Math.max(...bySource.values());
  return { share: furnace / s12, largest: furnace >= max - 0.5 };
}

export function attractStatements(model: YearModel, firstYearModel: YearModel | null, scenario: ScenarioOutput): Statement[] {
  const out: Statement[] = [];
  const total = model.root.co2eKg;
  out.push({ station: 'overview', key: 'attract.total', params: { year: { kind: 'year', value: model.year }, value: { kind: 'kg', value: total } }, subKey: 'attract.totalSub' });

  const s3 = model.root.childIds.map((id) => model.nodes.get(id)!).find((n) => n.scope === 3);
  if (s3 && total > 0) out.push({ station: 'scope3_edge', key: 'attract.scope3', params: { share: { kind: 'share', value: s3.co2eKg / total } } });

  const f = furnaceShare(model);
  if (f) out.push({ station: 'hardening_furnace', key: f.largest ? 'attract.furnaceLargest' : 'attract.furnace', params: { share: { kind: 'share', value: f.share } } });

  if (firstYearModel && firstYearModel.root.co2eKg > 0 && firstYearModel.year !== model.year) {
    const change = total / firstYearModel.root.co2eKg - 1;
    out.push({
      station: 'trend',
      key: change <= 0 ? 'attract.trendDown' : 'attract.trendUp',
      params: { share: { kind: 'share', value: Math.abs(change) }, year: { kind: 'year', value: firstYearModel.year } },
    });
  }

  // Scope 1+2 target and what the default plan reaches (gap shown openly, decision AP18)
  const target = scenario.targets.find((t) => t.scopes.includes(1) && t.scopes.includes(2) && !t.scopes.includes(3));
  if (target && target.valueAtTargetYearKg !== null && target.baseKg > 0) {
    const reached = 1 - target.valueAtTargetYearKg / target.baseKg;
    out.push({
      station: 'roof_pv',
      key: 'attract.target',
      params: { year: { kind: 'year', value: target.targetYear }, pct: { kind: 'pct', value: target.reductionPct } },
      subKey: reached >= 0 ? 'attract.planReaches' : 'attract.planRises',
    });
    out[out.length - 1]!.params.plan = { kind: 'share', value: Math.abs(reached) };
  }
  return out;
}
