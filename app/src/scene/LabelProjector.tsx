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
  const limits = useMemo(() => ({ top: 0, bottom: Infinity, frame: 0 }), []);
  useFrame(({ camera, size, gl }) => {
    // the drill panel covers the right part of the screen: labels stay left of it
    const width = size.width * (1 - sceneRuntime.panel);
    // Free band for labels: below the top bar (and the presenter bar), above the idle-tour statement.
    // Measured from the DOM every 5 frames, so it follows the layout without a re-render.
    if (limits.frame++ % 5 === 0) {
      const canvasTop = gl.domElement.getBoundingClientRect().top;
      const bottomOf = (sel: string) => {
        const el = document.querySelector(sel);
        const r = el?.getBoundingClientRect();
        return r && r.height > 0 ? r.bottom - canvasTop : 0;
      };
      const topOf = (sel: string) => {
        const el = document.querySelector(sel);
        const r = el?.getBoundingClientRect();
        return r && r.height > 0 ? r.top - canvasTop : Infinity;
      };
      limits.top = Math.max(bottomOf('.topbar'), bottomOf('.presenter-bar')) + GAP_PX;
      limits.bottom = topOf('.attract-statement') - GAP_PX;
    }
    const placed: { x: number; y: number; w: number; h: number; el: HTMLElement; flip: boolean }[] = [];
    // stem length without lift: 1.2rem (see .scene-label in styles.css)
    const stem = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) * 1.2;
    for (const p of points) {
      const el = elements.get(p.name);
      if (!el) continue;
      tmp.copy(p.v).project(camera);
      const x = ((tmp.x + 1) / 2) * size.width;
      const y = ((1 - tmp.y) / 2) * size.height;
      // pins behind the camera, behind the panel, under the bars or under the tour statement stay hidden
      const behind = tmp.z > 1 || x > width || y < limits.top || y > limits.bottom;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.visibility = behind ? 'hidden' : '';
      const box = el.firstElementChild as HTMLElement | null;
      if (behind || !box) continue;
      const h = box.offsetHeight;
      // not enough room above the pin (e.g. suppliers at the top edge): the label hangs below it
      const flip = y - stem - h < limits.top;
      if (flip) el.dataset.flip = '';
      else delete el.dataset.flip;
      placed.push({ x, y, w: box.offsetWidth, h, el, flip });
    }
    // Keep labels from covering each other: lower labels stay, upper ones are lifted on a longer stem;
    // hanging labels are pushed further down instead.
    placed.sort((a, b) => Number(a.flip) - Number(b.flip) || b.y - a.y);
    const boxes: { l: number; r: number; t: number; b: number }[] = [];
    for (const p of placed) {
      // keep the label on screen; the pin stays at the object
      const shift = Math.max(0, p.w / 2 + GAP_PX - p.x) - Math.max(0, p.x + p.w / 2 + GAP_PX - width);
      p.el.style.setProperty('--shift', `${shift.toFixed(0)}px`);
      const l = p.x + shift - p.w / 2;
      const r = p.x + shift + p.w / 2;
      const place = (flip: boolean) => {
        let top = flip ? p.y + stem : p.y - stem - p.h;
        for (let guard = 0; guard < boxes.length + 1; guard++) {
          const hit = boxes.find((b) => l < b.r + GAP_PX && r > b.l - GAP_PX && top < b.b + GAP_PX && top + p.h > b.t - GAP_PX);
          if (!hit) break;
          top = flip ? hit.b + GAP_PX : hit.t - GAP_PX - p.h;
        }
        return top;
      };
      let top = place(p.flip);
      // lifted into the bars by its neighbours: hang it below the pin instead
      if (!p.flip && top < limits.top) {
        p.flip = true;
        p.el.dataset.flip = '';
        top = place(true);
      }
      const lift = p.flip ? Math.max(0, top - (p.y + stem)) : Math.max(0, p.y - stem - p.h - top);
      p.el.style.setProperty('--lift', `${lift.toFixed(0)}px`);
      boxes.push({ l, r, t: top, b: top + p.h });
    }
  });
  return null;
}
