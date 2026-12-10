import { useCallback, useRef } from 'react';

/** Returns a tap handler that fires `onTrigger` after `count` taps within `windowMs`. */
export function useCornerTaps(count: number, windowMs: number, onTrigger: () => void) {
  const taps = useRef<number[]>([]);
  return useCallback(() => {
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < windowMs), now];
    if (taps.current.length >= count) {
      taps.current = [];
      onTrigger();
    }
  }, [count, windowMs, onTrigger]);
}
