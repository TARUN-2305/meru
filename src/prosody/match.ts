// Metre matching (HANDOFF §4.3).

import type { Metre, Syllable } from "./types";

/** The pattern pāda `padaIndex` (0-based) must follow. Anuṣṭubh uses "odd" for pādas 1 and 3. */
export function requiredPattern(metre: Metre, padaIndex: number): string {
  if (metre.kind === "fixed") return metre.pattern;
  return padaIndex % 2 === 0 ? metre.rule.odd : metre.rule.even;
}

export interface PatternMatch {
  required: string;
  found: string;
  fits: boolean;
  lengthOk: boolean;
  /** 0-based positions whose weight is wrong. Empty when the length is wrong. */
  mismatches: number[];
}

/** Compares position by position. "?" slots and the final position always match. */
export function matchPattern(required: string, found: string): PatternMatch {
  const lengthOk = required.length === found.length;
  const mismatches: number[] = [];
  if (lengthOk) {
    for (let i = 0; i < required.length - 1; i++) {
      if (required[i] !== "?" && required[i] !== found[i]) mismatches.push(i);
    }
  }
  return {
    required,
    found,
    lengthOk,
    mismatches,
    fits: lengthOk && mismatches.length === 0,
  };
}

export function matchPada(
  metre: Metre,
  padaIndex: number,
  syllables: readonly Syllable[],
): PatternMatch {
  return matchPattern(
    requiredPattern(metre, padaIndex),
    syllables.map((s) => s.weight).join(""),
  );
}
