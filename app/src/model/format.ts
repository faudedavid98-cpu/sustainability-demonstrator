/** Number formatting for the kiosk: tonnes, Euro, percent. Display only, no calculation. */
import type { Language } from '../i18n/translate';
import { LOCALES } from '../i18n/translate';
import type { ValueUnit } from './drill';

export interface Formatted {
  number: string;
  unit: string;
}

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
    return { number: nf(lang, 2).format(eur / 1_000_000), unit: lang === 'de' ? 'Mio €' : 'm €' };
  }
  return { number: nf(lang, 0).format(Math.round(eur)), unit: '€' };
}

export function formatValue(v: number, unit: ValueUnit, lang: Language): Formatted {
  return unit === 'co2e' ? formatTonnes(v, lang) : formatEuro(v, lang);
}

export function formatValueText(v: number, unit: ValueUnit, lang: Language): string {
  const f = formatValue(v, unit, lang);
  return `${f.number} ${f.unit}`;
}

export function formatPercent(share: number, lang: Language, digits = 0): string {
  return new Intl.NumberFormat(LOCALES[lang], { style: 'percent', maximumFractionDigits: digits }).format(share);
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
