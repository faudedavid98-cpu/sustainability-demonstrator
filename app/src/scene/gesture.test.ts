import { describe, expect, it } from 'vitest';
import { OVERVIEW_POSE } from './focus';
import { NEUTRAL_VIEW, YAW_LIMIT, ZOOM_MAX, ZOOM_MIN, applyFingers, applyWheel, isGesturePair, withUserView } from './gesture';

const dist = (p: { position: number[]; target: number[] }) => Math.hypot(...p.position.map((v, i) => v - p.target[i]!));

describe('two-finger gesture', () => {
  it('only fingers close together count as one gesture (UX 5: 25 % of the width)', () => {
    expect(isGesturePair({ x: 100, y: 100 }, { x: 400, y: 100 }, 3840)).toBe(true);
    expect(isGesturePair({ x: 100, y: 100 }, { x: 1200, y: 100 }, 3840)).toBe(false);
  });

  it('spreading the fingers zooms in, pinching zooms out, within limits', () => {
    const closer = applyFingers(NEUTRAL_VIEW, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: -50, y: 0 }, { x: 150, y: 0 });
    expect(closer.zoom).toBe(ZOOM_MIN);
    const farther = applyFingers(NEUTRAL_VIEW, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 40, y: 0 }, { x: 60, y: 0 });
    expect(farther.zoom).toBe(ZOOM_MAX);
    const bit = applyFingers(NEUTRAL_VIEW, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: -5, y: 0 }, { x: 105, y: 0 });
    expect(bit.zoom).toBeCloseTo(100 / 110);
  });

  it('turning the fingers turns the view, limited to sensible angles', () => {
    const quarter = applyFingers(NEUTRAL_VIEW, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 100 });
    expect(quarter.yaw).toBeCloseTo(-YAW_LIMIT);
    const small = applyFingers(NEUTRAL_VIEW, { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 0 }, { x: 100, y: 10 });
    expect(small.yaw).toBeCloseTo(-Math.atan2(10, 100));
  });

  it('the view keeps the target and scales the distance', () => {
    expect(withUserView(OVERVIEW_POSE, NEUTRAL_VIEW)).toBe(OVERVIEW_POSE);
    const v = withUserView(OVERVIEW_POSE, { yaw: 0.3, zoom: 0.8 });
    expect(v.target).toEqual(OVERVIEW_POSE.target);
    expect(dist(v)).toBeCloseTo(dist(OVERVIEW_POSE) * 0.8);
    expect(v.position[1]).toBeCloseTo(OVERVIEW_POSE.target[1] + (OVERVIEW_POSE.position[1] - OVERVIEW_POSE.target[1]) * 0.8);
  });

  it('mouse wheel zooms on a development PC', () => {
    expect(applyWheel(NEUTRAL_VIEW, -100).zoom).toBeLessThan(1);
    expect(applyWheel(NEUTRAL_VIEW, 100000).zoom).toBe(ZOOM_MAX);
  });
});
