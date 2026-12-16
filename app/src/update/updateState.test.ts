import { describe, expect, it } from 'vitest';
import { clockTime, errorText, inTauri, progressPercent } from './updateState';

describe('progressPercent', () => {
  it('is null while the size is unknown', () => {
    expect(progressPercent(500, undefined)).toBeNull();
    expect(progressPercent(500, 0)).toBeNull();
  });
  it('rounds and caps at 100', () => {
    expect(progressPercent(1, 3)).toBe(33);
    expect(progressPercent(5, 4)).toBe(100);
  });
});

describe('inTauri', () => {
  it('is false in the test environment', () => {
    expect(inTauri()).toBe(false);
  });
});

describe('errorText', () => {
  it('reads strings, errors and objects', () => {
    expect(errorText('offline')).toBe('offline');
    expect(errorText(new Error('boom'))).toBe('boom');
    expect(errorText({ code: 1 })).toBe('{"code":1}');
  });
});

describe('clockTime', () => {
  it('pads hours and minutes', () => {
    expect(clockTime(new Date(2026, 11, 16, 8, 5))).toBe('08:05');
  });
});
