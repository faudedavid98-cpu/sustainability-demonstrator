import { describe, expect, it } from 'vitest';
import { FrameWindow } from './frameStats';

describe('FrameWindow', () => {
  it('reports 60 fps for steady 16.67 ms frames', () => {
    const w = new FrameWindow(1000, 1000 / 60 + 1);
    for (let i = 0; i < 120; i++) w.add(1000 / 60);
    const s = w.stats();
    expect(s.fps).toBeCloseTo(60, 0);
    expect(s.slowShare).toBe(0);
  });

  it('detects a single slow frame', () => {
    const w = new FrameWindow(1000, 20);
    for (let i = 0; i < 50; i++) w.add(16);
    w.add(50);
    const s = w.stats();
    expect(s.worstFrameMs).toBe(50);
    expect(s.minFps).toBe(20);
    expect(s.slowShare).toBeGreaterThan(0);
  });

  it('drops frames older than the window', () => {
    const w = new FrameWindow(100, 20);
    w.add(90);
    for (let i = 0; i < 10; i++) w.add(10);
    expect(w.stats().worstFrameMs).toBe(10);
  });

  it('ignores invalid deltas', () => {
    const w = new FrameWindow(1000, 20);
    w.add(0);
    w.add(Number.NaN);
    expect(w.stats().fps).toBe(0);
  });
});
