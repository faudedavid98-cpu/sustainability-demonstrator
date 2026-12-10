import { invoke, isTauri } from '@tauri-apps/api/core';

/** Interval of the heartbeat; the app reloads the page after 30 s without one (src-tauri/src/lib.rs). */
const HEARTBEAT_MS = 5_000;

/** True inside the Tauri kiosk app, false in the plain browser (npm run dev). */
export const inKioskApp = isTauri();

/** Reports to the app that the page is alive. Returns a stop function. */
export function startHeartbeat(): () => void {
  if (!inKioskApp) return () => {};
  const beat = () => void invoke('kiosk_heartbeat').catch(() => {});
  beat();
  const timer = window.setInterval(beat, HEARTBEAT_MS);
  return () => window.clearInterval(timer);
}

/** Ends the kiosk app for maintenance; the watchdog does not restart it. */
export function exitKiosk(): void {
  if (inKioskApp) void invoke('kiosk_exit');
}
