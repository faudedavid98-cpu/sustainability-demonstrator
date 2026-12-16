/** Central tuning values for the kiosk. Change here, not in components. */
export const kioskConfig = {
  /** Back to start screen after this many seconds without touch. */
  idleTimeoutSeconds: 90,
  /** Duration of view transitions in milliseconds (concept: 200–400 ms). */
  transitionMs: 300,
  /** Taps in the top-left corner that toggle the FPS meter. */
  fpsToggleTaps: 5,
  /** Max time between those taps in milliseconds. */
  fpsToggleWindowMs: 2_000,
  /** Taps in the bottom-right corner that switch the presenter mode on and off (decision AP2). */
  presenterToggleTaps: 3,
  /** Max time between those taps in milliseconds. */
  presenterToggleWindowMs: 1_500,
  /** Device pixel ratio range for the 3D canvas. Upper bound limits 4K GPU load. */
  canvasDpr: [1, 1.5] as [number, number],
  /** Factor adjustments need a second person to approve (decision AP17, four eyes). */
  adjustmentFourEyes: true,
  /** Self-updater (release builds only): check quietly at start; installing needs the presenter's button. */
  updateCheckOnStart: true,
  /** Give up the update check after this many milliseconds (trade fair Wi-Fi can be slow). */
  updateCheckTimeoutMs: 15_000,
} as const;

export type PresentationMode = 'visitor' | 'presenter';
