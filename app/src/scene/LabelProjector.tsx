import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { sceneRuntime } from './CameraRig';

export interface LabelAnchor {
  name: string;
  position: [number, number, number];
}

const GAP_PX = 6;

/**
 * Projects anchor points of the plant onto the screen each frame and moves the
 * matching HTML labels (registered in `elements`) there. Only transform and
 * opacity change, so labels follow camera moves without React re-renders.
 */
export function LabelProjector({ anchors, elements }: { anchors: LabelAnchor[]; elements: Map<string, HTMLElement> }) {
  const points = useMemo(() => anchors.map((a) => ({ name: a.name, v: new Vector3(...a.position) })), [anchors]);
  const tmp = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    // the drill panel covers the right part of the screen: labels stay left of it
    const width = size.width * (1 - sceneRuntime.panel);
    const placed: { x: number; y: number; w: number; h: number; el: HTMLElement; box: HTMLElement }[] = [];
    for (const p of points) {
      const el = elements.get(p.name);
      if (!el) continue;
      tmp.copy(p.v).project(camera);
      // pins behind the panel or under the top bar (about 13rem incl. label, 1rem = 1/120 of the width) stay hidden
      const behind = tmp.z > 1 || ((tmp.x + 1) / 2) * size.width > width || ((1 - tmp.y) / 2) * size.height < (size.width / 120) * 13;
      const x = ((tmp.x + 1) / 2) * size.width;
      const y = ((1 - tmp.y) / 2) * size.height;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.visibility = behind ? 'hidden' : '';
      const box = el.firstElementChild as HTMLElement | null;
      if (!behind && box) placed.push({ x, y, w: box.offsetWidth, h: box.offsetHeight, el, box });
    }
    // Keep labels from covering each other: lower labels stay, upper ones are lifted on a longer stem.
    placed.sort((a, b) => b.y - a.y);
    const boxes: { l: number; r: number; t: number; b: number }[] = [];
    // stem length without lift: 1.2rem (see .scene-label in styles.css)
    const stem = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) * 1.2;
    for (const p of placed) {
      let bottom = p.y - stem;
      // keep the label on screen; the pin stays at the object
      const shift = Math.max(0, p.w / 2 + GAP_PX - p.x) - Math.max(0, p.x + p.w / 2 + GAP_PX - width);
      p.el.style.setProperty('--shift', `${shift.toFixed(0)}px`);
      const l = p.x + shift - p.w / 2;
      const r = p.x + shift + p.w / 2;
      for (let guard = 0; guard < boxes.length + 1; guard++) {
        const hit = boxes.find((b) => l < b.r + GAP_PX && r > b.l - GAP_PX && bottom > b.t - GAP_PX && bottom - p.h < b.b + GAP_PX);
        if (!hit) break;
        bottom = hit.t - GAP_PX;
      }
      const lift = Math.max(0, p.y - stem - bottom);
      p.el.style.setProperty('--lift', `${lift.toFixed(0)}px`);
      boxes.push({ l, r, t: bottom - p.h, b: bottom });
    }
  });
  return null;
}
