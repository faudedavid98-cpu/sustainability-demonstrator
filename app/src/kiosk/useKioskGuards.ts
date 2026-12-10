import { useEffect } from 'react';

/**
 * Blocks browser behaviour that has no place on a kiosk:
 * context menu (long press), pinch and ctrl+wheel zoom, drag of images,
 * text selection via double tap, browser shortcuts like reload or print.
 * OS-level lockdown (edge swipes, touch keyboard, autostart) follows in AP11.
 */
export function useKioskGuards(): void {
  useEffect(() => {
    const prevent = (event: Event) => event.preventDefault();

    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) event.preventDefault();
    };

    const onTouchMove = (event: TouchEvent) => {
      if (event.touches.length > 1) event.preventDefault();
    };

    const blockedKeys = new Set(['F5', 'F3', 'F7', 'F12']);
    const blockedCtrlKeys = new Set(['r', 'p', 's', 'f', 'g', 'u', 'j', '+', '-', '=', '0']);
    const onKeyDown = (event: KeyboardEvent) => {
      const ctrl = event.ctrlKey || event.metaKey;
      if (blockedKeys.has(event.key) || (ctrl && blockedCtrlKeys.has(event.key.toLowerCase()))) {
        event.preventDefault();
      }
    };

    const opts: AddEventListenerOptions = { passive: false };
    document.addEventListener('contextmenu', prevent);
    document.addEventListener('dragstart', prevent);
    document.addEventListener('selectstart', prevent);
    document.addEventListener('gesturestart', prevent, opts);
    document.addEventListener('wheel', onWheel, opts);
    document.addEventListener('touchmove', onTouchMove, opts);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('contextmenu', prevent);
      document.removeEventListener('dragstart', prevent);
      document.removeEventListener('selectstart', prevent);
      document.removeEventListener('gesturestart', prevent);
      document.removeEventListener('wheel', onWheel);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);
}
