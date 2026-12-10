/** Rolling frame statistics over a fixed time window. Pure, testable. */
export interface FrameStats {
  /** Average frames per second in the window. */
  fps: number;
  /** Lowest per-frame fps in the window (worst frame). */
  minFps: number;
  /** Longest frame in milliseconds. */
  worstFrameMs: number;
  /** Share of frames slower than the target budget (0..1). */
  slowShare: number;
}

export class FrameWindow {
  private readonly deltas: number[] = [];
  private sum = 0;

  constructor(
    private readonly windowMs: number,
    private readonly budgetMs: number,
  ) {}

  /** Adds one frame duration in milliseconds. */
  add(deltaMs: number): void {
    if (!(deltaMs > 0) || !Number.isFinite(deltaMs)) return;
    this.deltas.push(deltaMs);
    this.sum += deltaMs;
    while (this.sum > this.windowMs && this.deltas.length > 1) {
      this.sum -= this.deltas.shift() ?? 0;
    }
  }

  stats(): FrameStats {
    const n = this.deltas.length;
    if (n === 0) return { fps: 0, minFps: 0, worstFrameMs: 0, slowShare: 0 };
    let worst = 0;
    let slow = 0;
    for (const d of this.deltas) {
      if (d > worst) worst = d;
      if (d > this.budgetMs) slow++;
    }
    return {
      fps: (n * 1000) / this.sum,
      minFps: 1000 / worst,
      worstFrameMs: worst,
      slowShare: slow / n,
    };
  }
}
