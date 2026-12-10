import { useEffect, useRef, useState } from 'react';

const DURATION_MS = 600;
const easeOut = (x: number) => 1 - (1 - x) ** 3;

/**
 * Counts from the previous to the new value (600 ms, ease-out) when year,
 * unit or scenario change. Formatting stays with the caller.
 */
export function AnimatedNumber({ value, format }: { value: number; format: (v: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    const start = performance.now();
    const startValue = from.current;
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    if (startValue === value || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      from.current = value;
      setShown(value);
      return;
    }
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / DURATION_MS);
      const v = startValue + (value - startValue) * easeOut(p);
      from.current = v;
      setShown(v);
      raf.current = p < 1 ? requestAnimationFrame(tick) : null;
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
    };
  }, [value]);

  return <>{format(shown)}</>;
}
