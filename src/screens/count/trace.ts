// Step-by-step traces of uddiṣṭa and naṣṭa for the Count screen. Same arithmetic as src/prosody/pratyaya.ts, which
// the tests check against.
import type { Weight } from "../../prosody";

export interface UddishtaStep {
  /** 0-based syllable index, visited right to left. */
  index: number;
  weight: Weight;
  before: number;
  after: number;
}

/** Uddiṣṭa: start at 1; from the last syllable to the first, double, and subtract 1 for a guru. */
export function uddishtaSteps(pattern: string): UddishtaStep[] {
  const steps: UddishtaStep[] = [];
  let k = 1;
  for (let i = pattern.length - 1; i >= 0; i--) {
    const weight = pattern[i] as Weight;
    const before = k;
    k = 2 * k - (weight === "G" ? 1 : 0);
    steps.push({ index: i, weight, before, after: k });
  }
  return steps;
}

export interface NashtaStep {
  index: number;
  before: number;
  weight: Weight;
  after: number;
}

/** Naṣṭa: from the first syllable, an even row gives laghu and halves; an odd row gives guru and becomes (k + 1) / 2. */
export function nashtaSteps(n: number, row: number): NashtaStep[] {
  const steps: NashtaStep[] = [];
  let k = row;
  for (let i = 0; i < n; i++) {
    const even = k % 2 === 0;
    const after = even ? k / 2 : (k + 1) / 2;
    steps.push({ index: i, before: k, weight: even ? "L" : "G", after });
    k = after;
  }
  return steps;
}

/** Reads a pattern typed as L/G letters or as । and ऽ glyphs; anything else is ignored. */
export function parsePattern(text: string): string {
  return [...text.toUpperCase()]
    .map((c) =>
      c === "।" || c === "|" ? "L" : c === "ऽ" || c === "S" ? "G" : c,
    )
    .filter((c) => c === "L" || c === "G")
    .join("");
}

/** Number of laghus in row r of a prastāra: the 1 bits of r − 1 (guru = 0, laghu = 1). */
export function laghusInRow(row: number): number {
  let bits = row - 1;
  let count = 0;
  while (bits > 0) {
    count += bits & 1;
    bits >>>= 1;
  }
  return count;
}
