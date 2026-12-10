import { describe, expect, it } from 'vitest';
import { de } from './de';
import { en } from './en';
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
    expect(translate('de', 'placeholder.area', { n: 2 })).toBe('Bereich 2');
    expect(translate('en', 'placeholder.area', { n: 2 })).toBe('Area 2');
  });

  it('keeps unknown placeholders', () => {
    expect(translate('en', 'placeholder.area')).toBe('Area {n}');
  });
});
