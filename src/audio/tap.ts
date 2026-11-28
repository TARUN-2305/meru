// Tap and clap scoring. A deliberate change from HANDOFF §6.1, which timed how long Space was held: the demo has the
// class clap, and a clap has no length. So weight comes from the gap to the next tap (one beat laghu, two beats guru),
// which works the same for the Space key, a touch pad and microphone claps. The last syllable needs no gap: the
// pāda-end rule makes it guru.
import type { Weight } from "../prosody";

/** Gaps that differ by less than this ratio are treated as one length. */
const MIN_SPLIT_RATIO = 1.4;
/** With no long/short contrast to go on, a gap of at least this length counts as guru. */
const UNIFORM_GURU_MS = 400;

/**
 * Threshold between short (laghu) and long (guru) gaps: the geometric mean across the largest ratio jump in the
 * sorted gaps. Null when all gaps are about the same. (The handoff's "1.5 × median" fails on mostly-guru pādas,
 * where the median gap is itself a guru.)
 */
export function splitThreshold(intervals: readonly number[]): number | null {
  const sorted = [...intervals].sort((a, b) => a - b);
  let best = { ratio: 1, threshold: null as number | null };
  for (let i = 0; i + 1 < sorted.length; i++) {
    const ratio = sorted[i + 1] / Math.max(sorted[i], 1);
    if (ratio > best.ratio)
      best = { ratio, threshold: Math.sqrt(sorted[i] * sorted[i + 1]) };
  }
  return best.ratio >= MIN_SPLIT_RATIO ? best.threshold : null;
}

/** Weights of the gaps between consecutive taps (one fewer than the taps). */
export function gapWeights(times: readonly number[]): Weight[] {
  const intervals = times.slice(1).map((t, i) => t - times[i]);
  const threshold = splitThreshold(intervals);
  const median =
    [...intervals].sort((a, b) => a - b)[Math.floor(intervals.length / 2)] ?? 0;
  return intervals.map((gap) =>
    threshold === null
      ? median >= UNIFORM_GURU_MS
        ? "G"
        : "L"
      : gap >= threshold
        ? "G"
        : "L",
  );
}

/** Weights for a complete pāda tapped once per syllable: the gaps, then guru for the last syllable. */
export function classifyTaps(times: readonly number[]): Weight[] {
  if (times.length === 0) return [];
  return [...gapWeights(times), "G"];
}

export interface TapScore {
  /** Measured weights: one per gap, plus the pāda-end guru once every syllable was tapped. */
  weights: Weight[];
  hits: boolean[];
  score: number;
  total: number;
}

/** Scores taps against a pāda's pattern. Taps beyond the pāda are ignored; missing taps are misses. */
export function scoreTaps(times: readonly number[], pattern: string): TapScore {
  const total = pattern.length;
  const used = times.slice(0, total);
  const complete = used.length === total && total > 0;
  const weights = complete ? classifyTaps(used) : gapWeights(used);
  const hits = [...pattern].map((need, i) => {
    if (i >= weights.length) return false;
    if (i === total - 1) return true; // pāda end: guru by rule
    return need === "?" || weights[i] === need;
  });
  return { weights, hits, score: hits.filter(Boolean).length, total };
}
