import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, Plane, Vector3, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from 'three';
import manifest from '../../../assets/3d/plant.manifest.json';
import { SCENE_ASSETS } from '../model/sceneAssets';
import { ROOFS, type Highlight } from './focus';

/** Scope colours (docs/ux/design-tokens.json, ubineum CD). */
export const SCOPE_COLORS: Record<1 | 2 | 3, string> = { 1: '#162f82', 2: '#027ab6', 3: '#2bd4bd' };

/** Roof technology that stands on a roof and goes with it (docs/3d-szene.md). */
const ROOF_EXTRAS: Record<string, string[]> = { hall_roof: ['ac_units'] };
/** Objects that reach through a roof: the part above the roof is cut off while the roof is away. */
const CLIP_ABOVE: Record<string, { anchor: string; y: number }[]> = {
  hall_roof: [{ anchor: 'extraction', y: 1.3 }],
  paint_roof: [{ anchor: 'paint_line', y: 1.4 }],
};

/** Smoothing time constants in seconds. */
const HIGHLIGHT_TAU = 0.12;
const ROOF_TAU = 0.14;
/** Share of the scope colour mixed into a highlighted object (strong / soft). */
const TINT = { strong: 0.5, soft: 0.35 } as const;

const ROUTES = Object.keys(manifest.routes);
const HIGHLIGHTABLE = [...SCENE_ASSETS.map((a) => a.anchor), ...ROUTES];

interface MeshEntry {
  mesh: Mesh;
  /** Highlightable groups above this mesh, nearest first. */
  owners: string[];
  base: { color: Color; emissive: Color; emissiveIntensity: number; transparent: boolean; opacity: number } | null;
  work: MeshStandardMaterial | null;
}

/** Gives a mesh its own material once, so shared materials stay untouched (AP7 note). */
function workMaterial(e: MeshEntry): MeshStandardMaterial {
  if (!e.work) {
    const original = e.mesh.material as Material as MeshStandardMaterial;
    e.work = original.clone();
    e.base = {
      color: original.color.clone(),
      emissive: original.emissive.clone(),
      emissiveIntensity: original.emissiveIntensity,
      transparent: original.transparent,
      opacity: original.opacity,
    };
    e.mesh.material = e.work;
  }
  return e.work;
}

const meshesUnder = (root: Object3D | undefined): Mesh[] => {
  const out: Mesh[] = [];
  root?.traverse((o) => {
    if ((o as Mesh).isMesh) out.push(o as Mesh);
  });
  return out;
};

/**
 * Highlights (scope colour tint and a soft glow), fading roofs and the heat
 * pump that only exists from 2026. Only colours, opacity and visibility
 * change; no new draw calls (budget 150, model uses 124).
 */
export function useSceneEffects(
  scene: Object3D,
  opts: { highlights: Map<string, Highlight>; hiddenRoofs: string[]; year: number },
) {
  const setup = useMemo(() => {
    const entries = new Map<Mesh, MeshEntry>();
    const entry = (mesh: Mesh) => {
      let e = entries.get(mesh);
      if (!e) {
        e = { mesh, owners: [], base: null, work: null };
        entries.set(mesh, e);
      }
      return e;
    };
    for (const name of HIGHLIGHTABLE) {
      for (const mesh of meshesUnder(scene.getObjectByName(name))) entry(mesh).owners.push(name);
    }
    // nearest owner first: deeper groups were added later for nested names, so sort by depth
    const depth = (name: string) => {
      let d = 0;
      for (let o = scene.getObjectByName(name)?.parent; o; o = o.parent) d++;
      return d;
    };
    for (const e of entries.values()) e.owners.sort((a, b) => depth(b) - depth(a));

    const roofs = ROOFS.map((roof) => ({
      roof,
      meshes: [roof, ...(ROOF_EXTRAS[roof] ?? [])].flatMap((n) => meshesUnder(scene.getObjectByName(n))).map(entry),
      clips: (CLIP_ABOVE[roof] ?? []).map((c) => ({
        plane: new Plane(new Vector3(0, -1, 0), 1000),
        y: c.y,
        meshes: meshesUnder(scene.getObjectByName(c.anchor)).map(entry),
      })),
    }));
    for (const r of roofs) {
      for (const c of r.clips) for (const e of c.meshes) workMaterial(e).clippingPlanes = [c.plane];
    }

    const dated: { obj: Object3D; from: number }[] = [];
    scene.traverse((o) => {
      const from = (o.userData as { activeFrom?: string }).activeFrom;
      if (from) dated.push({ obj: o, from: Number(from.slice(0, 4)) });
    });
    return { entries: [...entries.values()], roofs, dated };
  }, [scene]);

  const level = useRef(new Map<string, number>());
  const roofLevel = useRef(new Map<string, number>(ROOFS.map((r) => [r, 1])));
  const colors = useMemo(() => Object.fromEntries(Object.entries(SCOPE_COLORS).map(([k, v]) => [k, new Color(v)])) as Record<string, Color>, []);

  useLayoutEffect(() => {
    for (const d of setup.dated) d.obj.visible = opts.year >= d.from;
  }, [setup, opts.year]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const kH = 1 - Math.exp(-dt / HIGHLIGHT_TAU);
    const kR = 1 - Math.exp(-dt / ROOF_TAU);
    const pulse = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 2.4);

    // highlight levels per group, smoothed
    const lv = level.current;
    for (const name of HIGHLIGHTABLE) {
      const target = opts.highlights.has(name) ? 1 : 0;
      const cur = lv.get(name) ?? 0;
      if (cur === target) continue;
      const next = Math.abs(target - cur) < 0.002 ? target : cur + (target - cur) * kH;
      lv.set(name, next);
    }

    for (const e of setup.entries) {
      let best: string | null = null;
      let v = 0;
      for (const o of e.owners) {
        const x = lv.get(o) ?? 0;
        if (x > v) [best, v] = [o, x];
      }
      if (v === 0 && !e.work) continue;
      const m = workMaterial(e);
      const base = e.base!;
      const h = best ? (opts.highlights.get(best) ?? null) : null;
      if (v === 0 || !h) {
        m.color.copy(base.color);
        m.emissive.copy(base.emissive);
        m.emissiveIntensity = base.emissiveIntensity;
        continue;
      }
      const c = colors[h.scope]!;
      m.color.copy(base.color).lerp(c, TINT[h.level] * v);
      const glow = (h.level === 'strong' ? 0.1 + 0.15 * pulse : 0.06) * v;
      m.emissive.copy(base.emissive).lerp(c, Math.min(1, glow * 3));
      m.emissiveIntensity = Math.max(base.emissiveIntensity, glow);
    }

    // roofs fade out and in
    for (const r of setup.roofs) {
      const target = opts.hiddenRoofs.includes(r.roof) ? 0 : 1;
      const cur = roofLevel.current.get(r.roof)!;
      if (cur === target) continue;
      const next = Math.abs(target - cur) < 0.01 ? target : cur + (target - cur) * kR;
      roofLevel.current.set(r.roof, next);
      for (const e of r.meshes) {
        const m = workMaterial(e);
        const fading = next < 1;
        const transparent = fading || e.base!.transparent;
        if (m.transparent !== transparent) {
          m.transparent = transparent;
          m.needsUpdate = true;
        }
        m.opacity = e.base!.opacity * next;
        m.depthWrite = !transparent;
        e.mesh.visible = next > 0.01;
      }
      for (const c of r.clips) c.plane.constant = next < 1 ? c.y : 1000;
    }
  });
}
