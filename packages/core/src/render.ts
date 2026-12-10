// Plain-text rendering of a derivation (German or English), e.g. for the
// info panel, tests and exports. The app may render the same tree richer.

import type { Explanation } from './explain.ts';

export type Lang = 'de' | 'en';

const T = {
  de: {
    sum: 'Summe',
    of: 'aus',
    items: 'Positionen',
    quantity: 'Menge',
    values: 'Einzelwerte',
    measured: 'gemessen',
    calculated: 'berechnet',
    estimated: 'geschätzt',
    allocSub: 'Anteil am Hauptzähler, verteilt nach Unterzähler',
    allocRest: 'Rest des Hauptzählers, der keinem Unterzähler zugeordnet ist',
    converted: 'umgerechnet',
    factor: 'Faktor',
    source: 'Quelle',
    refYear: 'Bezugsjahr',
    adjusted: 'Angepasster Faktor',
    original: 'Original',
    reason: 'Grund',
    by: 'erfasst von',
    approved: 'freigegeben von',
    contract: 'Lieferantenwert laut Stromkennzeichnung',
    fallback: 'Ersatzwert (standortbasiert), weil kein Lieferantenwert vorliegt',
    gases: 'Treibhausgase',
    gwp: 'GWP',
    blend: 'Gemisch aus',
    rfi: 'Zuschlag Höhenwirkung (RFI): CO2 × ',
    result: 'Ergebnis',
    unitPrice: 'Preis',
    shadow: 'Schattenpreis, keine echte Ausgabe',
  },
  en: {
    sum: 'Sum',
    of: 'of',
    items: 'items',
    quantity: 'Quantity',
    values: 'values',
    measured: 'measured',
    calculated: 'calculated',
    estimated: 'estimated',
    allocSub: 'share of the main meter, split by sub-meter',
    allocRest: 'remainder of the main meter not covered by a sub-meter',
    converted: 'converted',
    factor: 'Factor',
    source: 'Source',
    refYear: 'reference year',
    adjusted: 'Adjusted factor',
    original: 'original',
    reason: 'Reason',
    by: 'entered by',
    approved: 'approved by',
    contract: 'supplier value from the electricity disclosure',
    fallback: 'fallback (location-based) because no supplier value is available',
    gases: 'Greenhouse gases',
    gwp: 'GWP',
    blend: 'blend of',
    rfi: 'Non-CO2 effect of flights (RFI): CO2 × ',
    result: 'Result',
    unitPrice: 'Price',
    shadow: 'shadow price, not an actual expense',
  },
} as const;

/** Formats a number; values below 1 keep 4 significant digits so small factors stay readable. */
export function formatNumber(v: number, lang: Lang, maxDigits = 2): string {
  const locale = lang === 'de' ? 'de-DE' : 'en-GB';
  const abs = Math.abs(v);
  if (abs !== 0 && abs < 1) return new Intl.NumberFormat(locale, { maximumSignificantDigits: 4 }).format(v);
  return new Intl.NumberFormat(locale, { maximumFractionDigits: maxDigits }).format(v);
}

function formatValue(e: Explanation, lang: Lang): string {
  if (e.unit === 'EUR') return `${formatNumber(e.value, lang, 0)} €`;
  return `${formatNumber(e.value / 1000, lang, 2)} t CO2e`;
}

/** Renders one node (not its whole subtree) as text lines. */
export function renderExplanation(e: Explanation, lang: Lang, label: (key: string) => string = (k) => k): string[] {
  const t = T[lang];
  const n = (v: number, d = 2) => formatNumber(v, lang, d);
  const out: string[] = [];
  if (e.emissionLine) {
    const l = e.emissionLine;
    const q = l.quality;
    const total = q.measured + q.calculated + q.estimated || 1;
    const parts = (['measured', 'calculated', 'estimated'] as const)
      .filter((k) => q[k] !== 0)
      .map((k) => `${Math.round((q[k] / total) * 100)} % ${t[k]}`);
    out.push(`${t.quantity}: ${n(l.quantity)} ${l.quantityUnit} (${l.recordCount} ${t.values}, ${parts.join(', ')})`);
    if (l.allocation) {
      const pct = l.allocation.parentQuantity > 0 ? ` ${n((l.quantity / l.allocation.parentQuantity) * 100, 1)} %` : '';
      out.push(`  ${l.allocation.kind === 'sub_meter' ? t.allocSub : t.allocRest}:${pct} ${t.of} ${n(l.allocation.parentQuantity)} ${l.quantityUnit}`);
    }
    if (l.quantityUnit !== l.factorUnit) out.push(`  ${t.converted}: ${n(l.quantityInFactorUnit, 4)} ${l.factorUnit}`);
    const f = l.factor;
    out.push(`${t.factor}: ${n(l.co2ePerUnit, 3)} kg CO2e/${l.factorUnit}`);
    const p = f.provenance;
    if (p.kind === 'published')
      out.push(`  ${t.source}: ${p.publisher} ${p.version}${p.validYear ? `, ${t.refYear} ${p.validYear}` : ''}${p.sourceRef ? ` (${p.sourceRef})` : ''}`);
    if (p.kind === 'contract') out.push(`  ${t.source}: ${t.contract}, ${p.publisher}${p.title ? ` – ${p.title}` : ''}`);
    if (p.kind === 'fallback') out.push(`  ${t.source}: ${t.fallback}; ${p.publisher} ${p.version}`);
    if (p.kind === 'adjusted' && p.adjustment) {
      const a = p.adjustment;
      out.push(`  ${t.adjusted}${a.originalCo2ePerUnit !== null ? ` (${t.original}: ${n(a.originalCo2ePerUnit, 3)})` : ''}`);
      out.push(`  ${t.reason}: ${a.reason}${a.evidence ? ` (${a.evidence})` : ''}`);
      out.push(`  ${t.by} ${a.createdBy} (${a.createdAt.slice(0, 10)}), ${t.approved} ${a.approvedBy} (${a.approvedAt.slice(0, 10)})`);
    }
    out.push(`${t.gases}:`);
    for (const g of l.gases) {
      if (g.gas === 'RFI') {
        out.push(`  ${t.rfi}${n(Number(g.gwpDerivation.note?.split(':')[1] ?? 1), 2)} − CO2 = ${n(g.co2eKg / 1000)} t CO2e`);
        continue;
      }
      const blend = g.gwpDerivation.components
        ? ` (${t.blend} ${g.gwpDerivation.components.map((c) => `${Math.round(c.massShare * 100)} % ${c.component} × ${n(c.gwp, 0)}`).join(' + ')})`
        : '';
      out.push(
        `  ${g.gas}: ${n(l.quantityInFactorUnit, 2)} × ${n(g.valuePerUnit, 3)} kg = ${n(g.gasKg)} kg × ${t.gwp} ${n(g.gwp, 1)}${blend} = ${n(g.co2eKg / 1000)} t CO2e`,
      );
    }
    out.push(`${t.result}: ${n(l.quantityInFactorUnit)} ${l.factorUnit} × ${n(l.co2ePerUnit, 3)} kg CO2e/${l.factorUnit} = ${formatValue(e, lang)}`);
    return out;
  }
  if (e.costLine) {
    const c = e.costLine;
    out.push(`${n(c.basisQuantity)} ${c.basisUnit} × ${n(c.unitPriceEur, 4)} €/${c.basisUnit} = ${formatValue(e, lang)}${c.isShadow ? ` (${t.shadow})` : ''}`);
    return out;
  }
  out.push(`${label(e.labelKey)}: ${formatValue(e, lang)}`);
  if (e.children.length > 0) {
    out.push(`${t.sum} ${t.of} ${e.children.length} ${t.items}:`);
    for (const c of e.children)
      out.push(`  ${label(c.labelKey)}: ${formatValue(c, lang)}${c.shareOfParent !== null ? ` (${formatNumber(Math.round(c.shareOfParent * 1000) / 10, lang, 1)} %)` : ''}`);
  }
  return out;
}
