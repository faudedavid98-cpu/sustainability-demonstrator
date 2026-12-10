/**
 * What the 3D plant shows for a level of the drilldown (AP10): camera pose,
 * highlighted objects in scope colours, hidden roofs and active supply routes.
 * Pure functions, no three.js, so the rules are testable.
 */
import manifest from '../../../assets/3d/plant.manifest.json';
import { assetValueWithin, dominantScope, labelSetFor, type DrillNode, type YearModel } from '../model/drill';
import { LABEL_SETS, SCENE_ASSETS } from '../model/sceneAssets';

export type Vec3 = [number, number, number];

export interface CameraPose {
  position: Vec3;
  target: Vec3;
  /** Share of the screen width covered by the drill panel on the right (0 = none). */
  panel: number;
}

export type HighlightLevel = 'strong' | 'soft';

export interface Highlight {
  level: HighlightLevel;
  scope: 1 | 2 | 3;
}

export interface SceneFocus {
  pose: CameraPose;
  /** anchor (glTF node name) → highlight. */
  highlights: Map<string, Highlight>;
  /** Roof nodes to fade out, so the highlighted machines inside are visible. */
  hiddenRoofs: string[];
  /** Supply routes (route_*) leading to or from a highlighted object. */
  activeRoutes: string[];
}

/**
 * Share of the screen width the drill panel covers: `.view-panel` is 46rem
 * wide plus 2rem padding, 1rem = 1/120 of the width (styles.css, AP8).
 */
export const PANEL_SHARE = 48 / 120;

/** Objects inside a building and the roof that hides them. */
export const ROOF_OF: Record<string, string> = {
  cnc_line: 'hall_roof',
  compressors: 'hall_roof',
  extraction: 'hall_roof',
  hardening_furnace: 'hardening_roof',
  paint_line: 'paint_roof',
  warehouse: 'warehouse_roof',
};

export const ROOFS = ['hall_roof', 'warehouse_roof', 'hardening_roof', 'paint_roof'] as const;

interface ManifestAnchor {
  label: number[];
  focus?: { position: number[]; target: number[] };
}

const anchors = manifest.anchors as Record<string, ManifestAnchor>;
const routes = manifest.routes as Record<string, { from: string; to: string; length: number; points: number[][] }>;

export const OVERVIEW_POSE: CameraPose = {
  position: manifest.defaultCamera.position as Vec3,
  target: manifest.defaultCamera.target as Vec3,
  panel: 0,
};

export const CAMERA_FOV = manifest.defaultCamera.fov;

/**
 * Camera pose that shows all points in the free part of the screen (left of
 * the panel). Keeps the viewing direction of the overview camera.
 */
export function fitPose(points: Vec3[], panel: number, aspect = 16 / 9): CameraPose {
  const [px, py, pz] = OVERVIEW_POSE.position;
  const [tx, ty, tz] = OVERVIEW_POSE.target;
  const dir = [px - tx, py - ty, pz - tz];
  const len = Math.hypot(dir[0]!, dir[1]!, dir[2]!);
  const unit = dir.map((d) => d / len) as Vec3;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [x, , z] of points) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const center: Vec3 = [(minX + maxX) / 2, 0, (minZ + maxZ) / 2];
  // margin for the labels (about 3 units wide) and for perspective: near points appear wider
  const halfW = ((maxX - minX) / 2) * 1.2 + 4.5;
  const halfD = ((maxZ - minZ) / 2) * 1.2 + 3;

  const tanV = Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180);
  const tanH = tanV * aspect * (1 - panel);
  // the camera looks down steeply, so depth on the ground shrinks on screen by the elevation sine
  const elevationSin = unit[1];
  const distance = Math.min(Math.max(halfW / tanH, (halfD * elevationSin) / tanV, 14), len * 1.7);
  return {
    position: [center[0] + unit[0] * distance, center[1] + unit[1] * distance, center[2] + unit[2] * distance],
    target: center,
    panel,
  };
}

/** Camera pose for one object: the hand-placed focus point from the manifest. */
export function anchorPose(anchor: string, panel: number): CameraPose | null {
  const f = anchors[anchor]?.focus;
  if (!f) return null;
  // aim between object and its label, so the label stays below the top bar
  const label = anchors[anchor]!.label;
  const t: Vec3 = [f.target[0]!, (f.target[1]! + label[1]!) / 2, f.target[2]!];
  // Distance from the manifest camera point, direction from the south and steep (like the
  // overview), so nothing stands between camera and object and an open building shows its inside.
  // Next to the panel only (1 - panel) of the width is left, so the camera moves back.
  const dist = Math.hypot(f.position[0]! - t[0], f.position[1]! - t[1], f.position[2]! - t[2]) * (FOCUS_PULLBACK / Math.max(0.3, 1 - panel));
  const position: Vec3 = [t[0], t[1] + dist * FOCUS_ELEVATION_SIN, t[2] + dist * Math.sqrt(1 - FOCUS_ELEVATION_SIN ** 2)];
  return { position, target: t, panel };
}

/** Elevation of the camera above an object: 52°. */
const FOCUS_ELEVATION_SIN = Math.sin((52 * Math.PI) / 180);
/** Extra distance to an object compared to the manifest camera point (context around it stays visible). */
const FOCUS_PULLBACK = 1.2;

const labelPoint = (anchor: string): Vec3 | null => (anchors[anchor] ? (anchors[anchor].label as Vec3) : null);

/** Anchors that stand for a node: the asset itself, or the objects of a source. */
function anchorsOfNode(node: DrillNode): string[] {
  if (node.kind === 'asset') return [node.id.slice('asset:'.length)];
  if (node.sourceCode) {
    const code = node.sourceCode;
    const exact = SCENE_ASSETS.filter((a) => a.sources.length === 1 && a.sources[0] === code).map((a) => a.anchor);
    if (exact.length) return exact;
    return SCENE_ASSETS.filter((a) => a.sources.includes(code)).map((a) => a.anchor);
  }
  return [];
}

/** Everything the scene shows for the current level (null = overview). */
export function focusFor(model: YearModel, current: DrillNode | null, aspect = 16 / 9): SceneFocus {
  const highlights = new Map<string, Highlight>();
  if (!current) return { pose: OVERVIEW_POSE, highlights, hiddenRoofs: [], activeRoutes: [] };

  const own = anchorsOfNode(current);
  let pose: CameraPose;
  if (own.length > 0) {
    for (const anchor of own) {
      const node = model.nodes.get(`asset:${anchor}`);
      const scope = (current.scope ?? (node ? dominantScope(model, node) : null)) ?? 1;
      highlights.set(anchor, { level: 'strong', scope });
    }
    pose =
      own.length === 1
        ? (anchorPose(own[0]!, PANEL_SHARE) ?? fitPose(own.map(labelPoint).filter((p): p is Vec3 => !!p), PANEL_SHARE, aspect))
        : fitPose(own.map(labelPoint).filter((p): p is Vec3 => !!p), PANEL_SHARE, aspect);
  } else {
    // a total, scope or category: all objects that carry a value there, like the labels
    const set = labelSetFor(model, current);
    for (const anchor of LABEL_SETS[set]) {
      const v = assetValueWithin(model, anchor, current);
      if (!v || Math.abs(v.co2eKg) < 0.5) continue;
      const node = model.nodes.get(`asset:${anchor}`);
      const scope = (current.scope ?? (node ? dominantScope(model, node) : null)) ?? 1;
      highlights.set(anchor, { level: 'soft', scope });
    }
    const points = [...highlights.keys()].map(labelPoint).filter((p): p is Vec3 => !!p);
    pose = points.length > 0 ? fitPose(points, PANEL_SHARE, aspect) : { ...OVERVIEW_POSE, panel: PANEL_SHARE };
  }

  const hiddenRoofs = [...new Set([...highlights.keys()].map((a) => ROOF_OF[a]).filter((r): r is string => !!r))];
  const activeRoutes = Object.entries(routes)
    .filter(([, r]) => highlights.has(r.from) || highlights.has(r.to))
    .map(([name]) => name);
  return { pose, highlights, hiddenRoofs, activeRoutes };
}

// ---------------------------------------------------------------------------
// Camera motion
// ---------------------------------------------------------------------------

export const easeInOut = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

const lerp3 = (a: Vec3, b: Vec3, k: number): Vec3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

export function lerpPose(a: CameraPose, b: CameraPose, k: number): CameraPose {
  return { position: lerp3(a.position, b.position, k), target: lerp3(a.target, b.target, k), panel: a.panel + (b.panel - a.panel) * k };
}

/** Rotates the camera position around the target's vertical axis. */
export function orbit(p: CameraPose, angleRad: number): CameraPose {
  const dx = p.position[0] - p.target[0];
  const dz = p.position[2] - p.target[2];
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return { ...p, position: [p.target[0] + dx * c - dz * s, p.position[1], p.target[2] + dx * s + dz * c] };
}

// ---------------------------------------------------------------------------
// Attract mode (idle state): guided camera tour through the manifest stations
// ---------------------------------------------------------------------------

export interface AttractStation {
  id: string;
  pose: CameraPose;
}

export const ATTRACT_STATIONS: AttractStation[] = manifest.attract.map((s) => ({
  id: s.id,
  pose: { position: s.position as Vec3, target: s.target as Vec3, panel: 0 },
}));

/** Seconds per station: move there, then drift slowly (UX: 8–12 s per station, about 60 s in total). */
export const ATTRACT_STATION_S = 12;
export const ATTRACT_MOVE_S = 3.5;
/** Slow orbit while a station is shown, in radians over the hold time. */
const ATTRACT_DRIFT_RAD = (7 * Math.PI) / 180;

/** Index of the station shown `seconds` after the tour started. */
export function attractIndex(seconds: number, count = ATTRACT_STATIONS.length): number {
  return Math.floor(Math.max(0, seconds) / ATTRACT_STATION_S) % count;
}

/**
 * Camera pose of the tour at `seconds`. The first move starts at `start`
 * (where the camera was when the tour began); afterwards it loops.
 */
export function attractPose(seconds: number, start: CameraPose, stations = ATTRACT_STATIONS): CameraPose {
  const s = Math.max(0, seconds);
  const i = attractIndex(s, stations.length);
  const u = s % ATTRACT_STATION_S;
  const here = stations[i]!.pose;
  const drift = (k: number) => (k - 0.5) * ATTRACT_DRIFT_RAD;
  if (u < ATTRACT_MOVE_S) {
    const from = s < ATTRACT_STATION_S ? start : orbit(stations[(i - 1 + stations.length) % stations.length]!.pose, drift(1));
    return lerpPose(from, orbit(here, drift(0)), easeInOut(u / ATTRACT_MOVE_S));
  }
  return orbit(here, drift((u - ATTRACT_MOVE_S) / (ATTRACT_STATION_S - ATTRACT_MOVE_S)));
}
