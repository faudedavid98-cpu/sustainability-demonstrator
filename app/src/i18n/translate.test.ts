import { describe, expect, it } from 'vitest';
import { de } from './de';
import { en } from './en';
import { DATA_LABELS } from './dataLabels';
import { translate } from './translate';

describe('translate', () => {
  it('has the same keys in all languages', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort());
  });

  it('has no empty texts', () => {
    for (const dict of [de, en]) {
      for (const value of Object.values(dict)) expect(value.trim()).not.toBe('');
    }
  });

  it('fills placeholders', () => {
    expect(translate('de', 'kpi.total', { year: 2026 })).toBe('Gesamt 2026');
    expect(translate('en', 'kpi.total', { year: 2026 })).toBe('Total 2026');
  });

  it('keeps unknown placeholders', () => {
    expect(translate('en', 'kpi.total')).toBe('Total {year}');
  });

  it('has the same data labels in all languages', () => {
    expect(Object.keys(DATA_LABELS.en).sort()).toEqual(Object.keys(DATA_LABELS.de).sort());
  });
});
