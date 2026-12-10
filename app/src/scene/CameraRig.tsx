import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { OVERVIEW_POSE, attractPose, easeInOut, lerpPose, type CameraPose } from './focus';
import { NEUTRAL_VIEW, applyFingers, applyWheel, isGesturePair, withUserView, type Point, type UserView } from './gesture';

/** Camera move to an object (UX 6: 900 ms, ease-in-out). */
export const CAMERA_MOVE_MS = 900;

/**
 * Values the camera writes each frame for others in the same frame
 * (LabelProjector hides labels behind the panel with it).
 */
export const sceneRuntime = { panel: 0 };

/**
 * Moves the camera to the pose of the current level. A new pose during a move
 * starts from where the camera is now (UX 6: input breaks off an animation).
 * The panel share shifts the image centre to the free part of the screen
 * with a view offset, so the object never sits behind the panel.
 * During the idle tour the pose follows the tour clock instead.
 * Two fingers close together on the plant turn and zoom it within limits
 * (UX 5); the next level starts again from its own view.
 */
export function CameraRig({ pose, attractSince }: { pose: CameraPose; attractSince: number | null }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const key = useMemo(() => JSON.stringify(pose), [pose]);
  const st = useRef({
    key: '',
    from: OVERVIEW_POSE,
    to: OVERVIEW_POSE,
    t0: 0,
    current: OVERVIEW_POSE,
    tourId: null as number | null,
    tourStart: OVERVIEW_POSE,
    offset: '',
    view: NEUTRAL_VIEW as UserView,
  });

  // Two-finger gesture on the plant (and the labels above it). Panels and bars keep their own touch handling.
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const onPlant = (t: EventTarget | null) =>
      t === gl.domElement || (t instanceof Element && t.closest('.scene-labels') !== null);
    const fingers = new Map<number, Point>();
    let pair: [number, number] | null = null;
    let suppressClickUntil = 0;

    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !onPlant(e.target)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!pair && fingers.size === 2) {
        const [a, b] = [...fingers.keys()] as [number, number];
        if (isGesturePair(fingers.get(a)!, fingers.get(b)!, window.innerWidth)) pair = [a, b];
      }
    };
    const move = (e: PointerEvent) => {
      const prev = fingers.get(e.pointerId);
      if (!prev) return;
      const next = { x: e.clientX, y: e.clientY };
      if (pair && pair.includes(e.pointerId)) {
        const [a, b] = pair;
        const a0 = fingers.get(a)!;
        const b0 = fingers.get(b)!;
        const a1 = a === e.pointerId ? next : a0;
        const b1 = b === e.pointerId ? next : b0;
        st.current.view = applyFingers(st.current.view, a0, b0, a1, b1);
        suppressClickUntil = performance.now() + 400;
      }
      fingers.set(e.pointerId, next);
    };
    const up = (e: PointerEvent) => {
      fingers.delete(e.pointerId);
      if (pair?.includes(e.pointerId)) pair = null;
    };
    // a label under a finger of the gesture must not open
    const click = (e: MouseEvent) => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && onPlant(e.target)) st.current.view = applyWheel(st.current.view, e.deltaY);
    };
    window.addEventListener('pointerdown', down, { passive: true });
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up, { passive: true });
    window.addEventListener('pointercancel', up, { passive: true });
    window.addEventListener('click', click, true);
    window.addEventListener('wheel', wheel, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('click', click, true);
      window.removeEventListener('wheel', wheel);
    };
  }, [gl]);

  useFrame(() => {
    const s = st.current;
    const now = performance.now();
    let p: CameraPose;
    if (attractSince !== null) {
      if (s.tourId !== attractSince) {
        s.tourId = attractSince;
        s.tourStart = s.current;
      }
      p = attractPose((now - attractSince) / 1000, s.tourStart);
      s.key = ''; // leaving the tour moves to the level's pose
      s.view = NEUTRAL_VIEW;
    } else {
      s.tourId = null;
      if (key !== s.key) {
        s.key = key;
        s.from = s.current;
        s.view = NEUTRAL_VIEW; // a new level starts from its own view
        s.to = pose;
        s.t0 = now;
      }
      const k = (now - s.t0) / CAMERA_MOVE_MS;
      p = withUserView(k >= 1 ? s.to : lerpPose(s.from, s.to, easeInOut(k)), s.view);
    }
    s.current = p;
    camera.position.set(p.position[0], p.position[1], p.position[2]);
    camera.lookAt(p.target[0], p.target[1], p.target[2]);
    sceneRuntime.panel = p.panel;

    const offX = Math.round((p.panel / 2) * size.width);
    const offKey = `${size.width}x${size.height}:${offX}`;
    if (offKey !== s.offset) {
      s.offset = offKey;
      if (offX === 0) camera.clearViewOffset();
      else camera.setViewOffset(size.width, size.height, offX, 0, size.width, size.height);
    }
  });
  return null;
}
