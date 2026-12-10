import { describe, expect, it } from 'vitest';
import manifest from '../../../assets/3d/plant.manifest.json';
import { parseAppData } from '../data/appData';
import demoData from '../data/demo-data.json';
import { buildYearModel } from '../model/drill';
import { SCENE_ASSETS } from '../model/sceneAssets';
import {
  ATTRACT_STATIONS,
  ATTRACT_STATION_S,
  OVERVIEW_POSE,
  PANEL_SHARE,
  ROOF_OF,
  attractIndex,
  attractPose,
  easeInOut,
  fitPose,
  focusFor,
} from './focus';

const data = parseAppData(demoData);
const model = buildYearModel(data, data.yearData.find((y) => y.year === 2026)!, 'location');
const node = (id: string) => model.nodes.get(id)!;

describe('scene focus', () => {
  it('overview: default camera, nothing highlighted, roofs on', () => {
    const f = focusFor(model, null);
    expect(f.pose).toEqual(OVERVIEW_POSE);
    expect(f.highlights.size).toBe(0);
    expect(f.hiddenRoofs).toEqual([]);
  });

  it('every scene object has a label point and a camera point in the manifest', () => {
    for (const a of SCENE_ASSETS) {
      const m = (manifest.anchors as Record<string, { label: number[]; focus?: unknown }>)[a.anchor];
      expect(m, a.anchor).toBeDefined();
      expect(m!.focus, a.anchor).toBeDefined();
    }
    for (const anchor of Object.keys(ROOF_OF)) expect(SCENE_ASSETS.some((a) => a.anchor === anchor)).toBe(true);
  });

  it('an object: strong highlight in its scope colour, own camera point, roof off, panel space kept', () => {
    const f = focusFor(model, node('asset:hardening_furnace'));
    expect(f.highlights.get('hardening_furnace')).toEqual({ level: 'strong', scope: 1 });
    expect(f.highlights.size).toBe(1);
    expect(f.hiddenRoofs).toEqual(['hardening_roof']);
    expect(f.pose.panel).toBe(PANEL_SHARE);
    expect(f.pose.target[0]).toBe(manifest.anchors.hardening_furnace.focus.target[0]);
    expect(f.pose.target[2]).toBe(manifest.anchors.hardening_furnace.focus.target[2]);
  });

  it('a scope: all its objects softly in that scope colour, routes only for Scope 3', () => {
    const s2 = focusFor(model, node('scope:2'));
    expect([...s2.highlights.values()].every((h) => h.level === 'soft' && h.scope === 2)).toBe(true);
    expect(s2.highlights.has('cnc_line')).toBe(true);
    expect(s2.hiddenRoofs).toContain('hall_roof');
    expect(s2.activeRoutes).toEqual([]);

    const s3 = focusFor(model, node('scope:3'));
    expect([...s3.highlights.values()].every((h) => h.scope === 3)).toBe(true);
    expect(s3.activeRoutes.sort()).toEqual(['route_aluminium', 'route_commuting', 'route_customers', 'route_steel']);
    expect(s3.hiddenRoofs).toEqual([]);
  });

  it('a source opened from a scope highlights the matching object', () => {
    const src = [...model.nodes.values()].find((n) => n.kind === 'source' && n.sourceCode === 'machining')!;
    const f = focusFor(model, src);
    expect([...f.highlights.keys()]).toEqual(['cnc_line']);
    expect(f.highlights.get('cnc_line')!.scope).toBe(2);
  });

  it('fitted views keep all points left of the panel', () => {
    const pose = fitPose([[-19.5, 0, -12.5], [19.5, 0, -12.5], [0, 0, 8]], PANEL_SHARE);
    const dist = Math.hypot(...pose.position.map((p, i) => p - pose.target[i]!));
    const tanH = Math.tan((17 * Math.PI) / 180) * (16 / 9) * (1 - PANEL_SHARE);
    expect(dist * tanH).toBeGreaterThanOrEqual(19.5);
  });
});

describe('camera motion', () => {
  it('easing starts and ends soft', () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(0.05)).toBeLessThan(0.01);
  });

  it('idle tour: five stations, about 60 s, loops, starts where the camera was', () => {
    expect(ATTRACT_STATIONS.map((s) => s.id)).toEqual(['overview', 'scope3_edge', 'hardening_furnace', 'trend', 'roof_pv']);
    const loop = ATTRACT_STATIONS.length * ATTRACT_STATION_S;
    expect(loop).toBeGreaterThanOrEqual(50);
    expect(loop).toBeLessThanOrEqual(70);
    expect(attractIndex(0)).toBe(0);
    expect(attractIndex(loop + 1)).toBe(0);
    const start = { position: [5, 5, 5] as [number, number, number], target: [0, 0, 0] as [number, number, number], panel: 0.4 };
    expect(attractPose(0, start)).toEqual(start);
    // the pose is continuous at a station change
    const a = attractPose(2 * ATTRACT_STATION_S - 0.001, start);
    const b = attractPose(2 * ATTRACT_STATION_S + 0.001, start);
    expect(Math.hypot(...a.position.map((p, i) => p - b.position[i]!))).toBeLessThan(0.05);
  });
});
