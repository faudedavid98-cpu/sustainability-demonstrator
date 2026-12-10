/** Number formatting for the kiosk: tonnes, Euro, percent. Display only, no calculation. */
import type { Language } from '../i18n/translate';
import { LOCALES } from '../i18n/translate';
import type { ValueUnit } from './drill';

export interface Formatted {
  number: string;
  unit: string;
}

/** Typographic minus (U+2212) instead of the hyphen Intl uses. */
const typoMinus = (s: string) => s.replace(/-/g, '\u2212');

const nf = (lang: Language, digits: number) =>
  new Intl.NumberFormat(LOCALES[lang], { minimumFractionDigits: 0, maximumFractionDigits: digits });

/** Tonnes with digits that fit the size: 1.840 t, 61,7 t, 0,62 t. */
export function formatTonnes(kg: number, lang: Language): Formatted {
  const t = kg / 1000;
  const abs = Math.abs(t);
  const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
  return { number: nf(lang, digits).format(t), unit: 't' };
}

/** Euro: millions as "1,23 Mio €", below that whole Euro. */
export function formatEuro(eur: number, lang: Language): Formatted {
  const abs = Math.abs(eur);
  if (abs >= 1_000_000) {
    return { number: typoMinus(nf(lang, 2).format(eur / 1_000_000)), unit: lang === 'de' ? 'Mio €' : '€m' };
  }
  return { number: typoMinus(nf(lang, 0).format(Math.round(eur))), unit: '€' };
}

export function formatValue(v: number, unit: ValueUnit, lang: Language): Formatted {
  return unit === 'co2e' ? formatTonnes(v, lang) : formatEuro(v, lang);
}

export function formatValueText(v: number, unit: ValueUnit, lang: Language): string {
  const f = formatValue(v, unit, lang);
  return `${f.number} ${f.unit}`;
}

/** Percent in the language's style: "42 %" (de, with no-break space) and "42%" (en). Negative values get a real minus. */
export function formatPercent(share: number, lang: Language, digits = 0): string {
  return typoMinus(new Intl.NumberFormat(LOCALES[lang], { style: 'percent', maximumFractionDigits: digits }).format(share));
}

/** Percent change with sign: "−9 %", "+3 %". */
export function formatSignedPercent(share: number, lang: Language, digits = 0): string {
  return typoMinus(new Intl.NumberFormat(LOCALES[lang], { style: 'percent', maximumFractionDigits: digits, signDisplay: 'exceptZero' }).format(share));
}

/** Change in CO2e with sign: "−201 t", "+208 t". */
export function formatSignedValueText(v: number, unit: ValueUnit, lang: Language): string {
  const text = formatValueText(Math.abs(v), unit, lang);
  if (Math.abs(v) < 0.5) return text;
  return `${v < 0 ? '\u2212' : '+'}${text}`;
}

/**
 * Chemical formulas with subscripts for display (CO2e → CO₂e, N2O → N₂O, CH4 → CH₄),
 * and a typographic minus before numbers ("-67 t" → "−67 t").
 * Texts from the core and the database use plain digits; only the display changes.
 */
export function chem(text: string): string {
  return text
    .replace(/(^|[\s(:=×])-(?=\d)/g, '$1\u2212')
    .replace(/\bCO2(?=e\b|\b|-)/g, 'CO\u2082').replace(/\bN2O\b/g, 'N\u2082O').replace(/\bCH4\b/g, 'CH\u2084').replace(/\bSF6\b/g, 'SF\u2086');
}

export function formatNumberPlain(v: number, lang: Language, digits = 0): string {
  return nf(lang, digits).format(v);
}

/** Quantity with sensible digits: 9.100.000 kWh → "9.100 MWh" for energy, others as they are. */
export function formatQuantity(q: number, unit: string, lang: Language): string {
  if (unit === 'kWh' && Math.abs(q) >= 10_000) return `${nf(lang, 0).format(q / 1000)} MWh`;
  const abs = Math.abs(q);
  const digits = abs >= 100 ? 0 : abs >= 1 ? 1 : 3;
  return `${nf(lang, digits).format(q)} ${unit}`;
}
