/**
 * Two-finger turn and zoom of the 3D plant (UX 5: two fingers close together
 * zoom and turn the plant, limited to sensible views). Pure math, no DOM.
 */
import { orbit, type CameraPose, type Vec3 } from './focus';

export interface Point {
  x: number;
  y: number;
}

/** The visitor's own change on top of the camera pose of the level. */
export interface UserView {
  /** Turn around the target, radians. */
  yaw: number;
  /** Distance multiplier: below 1 closer, above 1 farther. */
  zoom: number;
}

export const NEUTRAL_VIEW: UserView = { yaw: 0, zoom: 1 };

/** Limits: turn ±55°, zoom between 0.55× and 1.6× of the level's distance. */
export const YAW_LIMIT = (55 * Math.PI) / 180;
export const ZOOM_MIN = 0.55;
export const ZOOM_MAX = 1.6;

/** Two fingers farther apart than this share of the screen width are two people, not a gesture (UX 5). */
export const MAX_FINGER_GAP = 0.25;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function isGesturePair(a: Point, b: Point, screenWidth: number): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y) <= screenWidth * MAX_FINGER_GAP;
}

/**
 * New user view after the two fingers moved from (a0, b0) to (a1, b1):
 * turning the fingers turns the plant the same way, spreading them zooms in.
 */
export function applyFingers(view: UserView, a0: Point, b0: Point, a1: Point, b1: Point): UserView {
  const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y);
  const d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y);
  if (d0 < 1 || d1 < 1) return view;
  let turn = Math.atan2(b1.y - a1.y, b1.x - a1.x) - Math.atan2(b0.y - a0.y, b0.x - a0.x);
  if (turn > Math.PI) turn -= 2 * Math.PI;
  if (turn < -Math.PI) turn += 2 * Math.PI;
  return {
    yaw: clamp(view.yaw - turn, -YAW_LIMIT, YAW_LIMIT),
    zoom: clamp(view.zoom * (d0 / d1), ZOOM_MIN, ZOOM_MAX),
  };
}

/** Mouse wheel on a development PC: one notch (100 px) zooms by about 10 %. */
export function applyWheel(view: UserView, deltaY: number): UserView {
  return { ...view, zoom: clamp(view.zoom * Math.exp(deltaY * 0.001), ZOOM_MIN, ZOOM_MAX) };
}

/** Camera pose of the level with the visitor's turn and zoom applied. */
export function withUserView(pose: CameraPose, view: UserView): CameraPose {
  if (view.yaw === 0 && view.zoom === 1) return pose;
  const turned = orbit(pose, view.yaw);
  const t = turned.target;
  const position = [0, 1, 2].map((i) => t[i]! + (turned.position[i]! - t[i]!) * view.zoom) as Vec3;
  return { ...turned, position };
}
