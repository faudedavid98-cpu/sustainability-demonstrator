import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../i18n/LanguageContext';
import { FrameWindow, type FrameStats } from './frameStats';

const TARGET_FPS = 60;
const WINDOW_MS = 2_000;
const UPDATE_MS = 250;

/**
 * Frame rate overlay. Measures real browser frames via requestAnimationFrame,
 * i.e. what the viewer actually sees (3D scene, CSS animations and React together).
 */
export function FpsMeter() {
  const { t } = useLanguage();
  const [stats, setStats] = useState<FrameStats | null>(null);
  const [resolution, setResolution] = useState('');
  const [calls, setCalls] = useState<number | null>(null);
  const windowRef = useRef(new FrameWindow(WINDOW_MS, 1000 / TARGET_FPS + 2));

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastUpdate = last;
    const tick = (now: number) => {
      windowRef.current.add(now - last);
      last = now;
      if (now - lastUpdate >= UPDATE_MS) {
        lastUpdate = now;
        setStats(windowRef.current.stats());
        const info = (window as unknown as { __glInfo?: { render: { calls: number } } }).__glInfo;
        setCalls(info ? info.render.calls : null);
        const dpr = window.devicePixelRatio;
        setResolution(
          `${Math.round(window.innerWidth * dpr)}×${Math.round(window.innerHeight * dpr)} @${dpr.toFixed(2)}x`,
        );
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!stats) return null;
  const level = stats.fps >= 55 ? 'good' : stats.fps >= 40 ? 'warn' : 'bad';

  return (
    <div className={`fps-meter fps-${level}`} aria-hidden>
      <strong>{stats.fps.toFixed(0)} fps</strong>
      <span>
        {t('fps.min')} {stats.minFps.toFixed(0)}
      </span>
      <span>
        {t('fps.worst')} {stats.worstFrameMs.toFixed(1)} ms
      </span>
      <span>
        {t('fps.slow')} {(stats.slowShare * 100).toFixed(0)} %
      </span>
      <span>{resolution}</span>
      {calls !== null && (
        <span>
          {t('fps.calls')} {calls}
        </span>
      )}
    </div>
  );
}
