import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { PerspectiveCamera } from 'three';
import { OVERVIEW_POSE, attractPose, easeInOut, lerpPose, type CameraPose } from './focus';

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
  });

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
    } else {
      s.tourId = null;
      if (key !== s.key) {
        s.key = key;
        s.from = s.current;
        s.to = pose;
        s.t0 = now;
      }
      const k = (now - s.t0) / CAMERA_MOVE_MS;
      p = k >= 1 ? s.to : lerpPose(s.from, s.to, easeInOut(k));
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
