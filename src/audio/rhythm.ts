// Rhythm schedule (HANDOFF §5.5): pure timing, no audio. RhythmPlayer turns it into sound.
import type { Weight } from "../prosody";

export interface RhythmTiming {
  laghuMs: number;
  guruMs: number;
}

/** Tempo of Piṅgala's scan sweep in Compose: laghu 180 ms, guru 360 ms. */
export const SCAN_TIMING: RhythmTiming = { laghuMs: 180, guruMs: 360 };

/** A slower, recited tempo for listening on Hear. Same 1:2 ratio. */
export const RECITE_TIMING: RhythmTiming = { laghuMs: 260, guruMs: 520 };

/** Laghu: a short 660 Hz blip; guru: a long 440 Hz tone. */
export const TONES: Readonly<
  Record<Weight, { frequency: number; toneMs: number }>
> = {
  L: { frequency: 660, toneMs: 110 },
  G: { frequency: 440, toneMs: 300 },
};

export interface RhythmEvent {
  index: number;
  weight: Weight;
  startMs: number;
  /** Slot length: one beat for laghu, two for guru. */
  durationMs: number;
  frequency: number;
  /** How long the tone sounds inside its slot. */
  toneMs: number;
}

export function scheduleRhythm(
  weights: readonly Weight[],
  timing: RhythmTiming = SCAN_TIMING,
): RhythmEvent[] {
  let startMs = 0;
  return weights.map((weight, index) => {
    const durationMs = weight === "G" ? timing.guruMs : timing.laghuMs;
    const scale =
      durationMs / (weight === "G" ? SCAN_TIMING.guruMs : SCAN_TIMING.laghuMs);
    const event: RhythmEvent = {
      index,
      weight,
      startMs,
      durationMs,
      frequency: TONES[weight].frequency,
      toneMs: Math.round(TONES[weight].toneMs * scale),
    };
    startMs += durationMs;
    return event;
  });
}

export function totalDuration(events: readonly RhythmEvent[]): number {
  const last = events.at(-1);
  return last ? last.startMs + last.durationMs : 0;
}

/** Index of the syllable sounding at `elapsedMs`: -1 before the start, events.length after the end. */
export function indexAt(
  events: readonly RhythmEvent[],
  elapsedMs: number,
): number {
  if (elapsedMs < 0) return -1;
  for (let i = events.length - 1; i >= 0; i--) {
    if (elapsedMs >= events[i].startMs) {
      return elapsedMs < events[i].startMs + events[i].durationMs ? i : i + 1;
    }
  }
  return -1;
}
