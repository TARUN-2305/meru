// The Hear screen's state machine, kept pure so it can be tested without timers or audio.
import type { TapScore } from "../../audio/tap";
import type { SyllableVisual } from "../../components/MetreTrack";

export type Moment =
  /** Resting: every syllable inked. */
  | { kind: "rest" }
  /** The stylus is at syllable `index` (global, across pādas). Audible when started by Play. */
  | { kind: "incise"; index: number; audible: boolean }
  /** Lampblack is being rubbed across the leaf. */
  | { kind: "rub" }
  /** Collecting taps for one pāda (0-based). */
  | { kind: "tap"; pada: number; taps: number[]; source: "keys" | "mic" }
  | { kind: "scored"; pada: number; result: TapScore };

/** Per-pāda display states for MetreTrack, derived from the moment. */
export function syllableStates(
  moment: Moment,
  padaLengths: readonly number[],
): SyllableVisual[][] {
  let offset = 0;
  return padaLengths.map((length, pada) => {
    const start = offset;
    offset += length;
    return Array.from({ length }, (_, i): SyllableVisual => {
      const global = start + i;
      switch (moment.kind) {
        case "incise":
          return {
            ink: global <= moment.index ? "cut" : "groove",
            sounding: global === moment.index,
          };
        case "rub":
          return { ink: "inked" };
        case "tap":
          return pada === moment.pada
            ? { ink: "inked", sounding: i === moment.taps.length - 1 }
            : { ink: "inked" };
        case "scored":
          return pada === moment.pada
            ? { ink: "inked", tap: moment.result.hits[i] ? "hit" : "miss" }
            : { ink: "inked" };
        default:
          return { ink: "inked" };
      }
    });
  });
}

/** Moment after one more tap; null when the pāda is complete and should be scored. */
export function addTap(
  moment: Moment,
  timeMs: number,
  padaLength: number,
): Moment | null {
  if (moment.kind !== "tap") return moment;
  const taps = [...moment.taps, timeMs];
  return taps.length >= padaLength ? null : { ...moment, taps };
}
