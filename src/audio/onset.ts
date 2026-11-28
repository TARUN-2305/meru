// Clap onset detection from loudness frames: pure, so it can be tested without a microphone.

export interface OnsetOptions {
  /** Onset needs the level to exceed the noise floor by this factor. */
  floorFactor: number;
  /** ...and to exceed this absolute RMS level. */
  minLevel: number;
  /** Minimum time between two onsets. */
  refractoryMs: number;
  /** Noise floor smoothing per frame (exponential moving average). */
  floorAlpha: number;
}

const DEFAULTS: OnsetOptions = {
  floorFactor: 4,
  minLevel: 0.05,
  refractoryMs: 120,
  floorAlpha: 0.05,
};

/**
 * Fires once per clap: when the RMS level crosses an adaptive threshold from below, at most once per refractory
 * window. It re-arms when the level falls under half the threshold, so a clap's decay never fires twice.
 */
export class OnsetGate {
  private readonly options: OnsetOptions;
  private floor: number | null = null;
  private armed = true;
  private lastOnset = -Infinity;

  constructor(options: Partial<OnsetOptions> = {}) {
    this.options = { ...DEFAULTS, ...options };
  }

  /** Feeds one frame; returns true when a clap starts in it. */
  feed(rms: number, timeMs: number): boolean {
    this.floor ??= rms;
    const threshold = Math.max(
      this.options.minLevel,
      this.floor * this.options.floorFactor,
    );

    if (rms < threshold) {
      this.floor += (rms - this.floor) * this.options.floorAlpha;
      if (rms < threshold / 2) this.armed = true;
      return false;
    }
    if (!this.armed || timeMs - this.lastOnset < this.options.refractoryMs)
      return false;
    this.armed = false;
    this.lastOnset = timeMs;
    return true;
  }
}

export function rmsOf(samples: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / Math.max(samples.length, 1));
}
