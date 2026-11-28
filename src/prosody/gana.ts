import type { GanaLetter } from "./types";

/** Piṅgala's gaṇas (HANDOFF §4.3): eight groups of three syllables, plus g and l for a single syllable. */
export const GANAS: Readonly<Record<GanaLetter, string>> = {
  y: "LGG",
  m: "GGG",
  t: "GGL",
  r: "GLG",
  j: "LGL",
  bh: "GLL",
  n: "LLL",
  s: "LLG",
  g: "G",
  l: "L",
};

const BY_PATTERN = new Map(
  Object.entries(GANAS).map(([letter, pattern]) => [
    pattern,
    letter as GanaLetter,
  ]),
);

export function ganasToPattern(ganas: readonly GanaLetter[]): string {
  return ganas.map((letter) => GANAS[letter]).join("");
}

/** Names a pattern in gaṇas: groups of three from the left, then g or l for each remaining syllable. */
export function patternToGanas(pattern: string): GanaLetter[] {
  const ganas: GanaLetter[] = [];
  let i = 0;
  for (; i + 3 <= pattern.length; i += 3)
    ganas.push(lookup(pattern.slice(i, i + 3)));
  for (; i < pattern.length; i++) ganas.push(lookup(pattern[i]));
  return ganas;
}

function lookup(group: string): GanaLetter {
  const letter = BY_PATTERN.get(group);
  if (!letter) throw new RangeError(`"${group}" is not an L/G group`);
  return letter;
}

/** Total beats: laghu = 1 mātrā, guru = 2. */
export function matraOf(pattern: string): number {
  let beats = 0;
  for (const slot of pattern) beats += slot === "G" ? 2 : 1;
  return beats;
}
