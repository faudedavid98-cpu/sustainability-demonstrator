import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three';
import manifest from '../../../assets/3d/plant.manifest.json';
import { SCOPE_COLORS } from './useSceneEffects';

/** Distance between two moving dots and their speed, in scene units (1 = 10 m). */
const SPACING = 1.1;
const SPEED = 1.4;
const SPEED_ACTIVE = 2.6;
const HEIGHT = 0.16;

interface Route {
  name: string;
  points: Vector3[];
  /** Cumulative length at each point. */
  at: number[];
  length: number;
  first: number;
  count: number;
}

const ROUTES: Route[] = (() => {
  let first = 0;
  return Object.entries(manifest.routes).map(([name, r]) => {
    const points = r.points.map(([x, , z]) => new Vector3(x, HEIGHT, z));
    const at = [0];
    for (let i = 1; i < points.length; i++) at.push(at[i - 1]! + points[i]!.distanceTo(points[i - 1]!));
    const length = at[at.length - 1]!;
    const count = Math.max(2, Math.round(length / SPACING));
    const route = { name, points, at, length, first, count };
    first += count;
    return route;
  });
})();
const TOTAL = ROUTES.reduce((s, r) => s + r.count, 0);

function pointAt(r: Route, s: number, out: Vector3): Vector3 {
  let i = 1;
  while (i < r.at.length - 1 && r.at[i]! < s) i++;
  const a = r.at[i - 1]!;
  const k = (s - a) / Math.max(1e-6, r.at[i]! - a);
  return out.copy(r.points[i - 1]!).lerp(r.points[i]!, Math.min(1, Math.max(0, k)));
}

/**
 * Goods and people moving along the Scope 3 supply routes (AP2 decision:
 * Scope 3 as routes into the plant). All dots are one instanced mesh, so this
 * costs a single draw call. Active routes run faster with bigger dots.
 */
export function RouteFlow({ activeRoutes }: { activeRoutes: string[] }) {
  const ref = useRef<InstancedMesh>(null);
  const tmp = useMemo(() => ({ p: new Vector3(), q: new Quaternion(), s: new Vector3(), m: new Matrix4() }), []);
  const state = useRef(new Map<string, { offset: number; size: number }>(ROUTES.map((r) => [r.name, { offset: 0, size: 1 }])));

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const color = new Color(SCOPE_COLORS[3]);
    for (let i = 0; i < TOTAL; i++) mesh.setColorAt(i, color);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  useFrame((_, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    const dt = Math.min(delta, 0.1);
    for (const r of ROUTES) {
      const st = state.current.get(r.name)!;
      const active = activeRoutes.includes(r.name);
      st.offset = (st.offset + dt * (active ? SPEED_ACTIVE : SPEED)) % r.length;
      st.size += ((active ? 1.6 : 1) - st.size) * (1 - Math.exp(-dt / 0.2));
      const gap = r.length / r.count;
      for (let i = 0; i < r.count; i++) {
        const s = (st.offset + i * gap) % r.length;
        // dots shrink at both ends of the route, so they appear and vanish softly
        const edge = Math.min(1, s / 0.8, (r.length - s) / 0.8);
        pointAt(r, s, tmp.p);
        tmp.s.setScalar(st.size * edge);
        tmp.m.compose(tmp.p, tmp.q, tmp.s);
        mesh.setMatrixAt(r.first + i, tmp.m);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, TOTAL]} frustumCulled={false} renderOrder={1}>
      <sphereGeometry args={[0.11, 10, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
