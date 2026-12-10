import { describe, expect, it } from 'vitest';
import { initialNavState, navReducer, type NavLevel, type NavState } from './navStack';

const level = (id: string): NavLevel => ({ id, labelKey: 'placeholder.area', labelParams: { n: id } });
const a = level('a');
const b = level('b');
const c = level('c');

function deep(): NavState {
  return [a, b, c].reduce<NavState>((s, level) => navReducer(s, { type: 'push', level }), initialNavState);
}

describe('navReducer', () => {
  it('pushes levels forward', () => {
    const s = deep();
    expect(s.stack.map((l) => l.id)).toEqual(['a', 'b', 'c']);
    expect(s.direction).toBe('forward');
  });

  it('goes back one level', () => {
    const s = navReducer(deep(), { type: 'back' });
    expect(s.stack.map((l) => l.id)).toEqual(['a', 'b']);
    expect(s.direction).toBe('back');
  });

  it('ignores back on the start screen', () => {
    expect(navReducer(initialNavState, { type: 'back' })).toBe(initialNavState);
  });

  it('jumps to a breadcrumb depth', () => {
    const s = navReducer(deep(), { type: 'jump', depth: 1 });
    expect(s.stack.map((l) => l.id)).toEqual(['a']);
  });

  it('clamps jump depth', () => {
    const s = deep();
    expect(navReducer(s, { type: 'jump', depth: 99 })).toBe(s);
    expect(navReducer(s, { type: 'jump', depth: -1 }).stack).toEqual([]);
  });

  it('returns home', () => {
    expect(navReducer(deep(), { type: 'home' }).stack).toEqual([]);
  });
});
