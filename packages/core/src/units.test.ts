import { describe, expect, it } from 'vitest';
import { convertMass } from './units.ts';

describe('convertMass', () => {
  it('converts kg to t', () => {
    expect(convertMass(2_500, 'kg', 't')).toBe(2.5);
  });

  it('converts t to g', () => {
    expect(convertMass(1, 't', 'g')).toBe(1_000_000);
  });

  it('keeps the value for identical units', () => {
    expect(convertMass(42, 'kg', 'kg')).toBe(42);
  });

  it('rejects non-finite values', () => {
    expect(() => convertMass(Number.NaN, 'kg', 't')).toThrow(RangeError);
  });
});
