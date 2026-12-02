// Layout helpers shared by Leaf and MetreTrack (kept out of component files for fast refresh).

/** Verse size for the longest line on a leaf, in syllables: short metres read large, long ones stay on one line. */
export function verseSizeFor(syllablesPerLine: number): number {
  if (syllablesPerLine <= 8) return 36;
  if (syllablesPerLine <= 12) return 32;
  if (syllablesPerLine <= 16) return 28;
  if (syllablesPerLine <= 19) return 26;
  return 24;
}

/** Indices after which a caesura falls: [4, 6, 7] gives breaks after syllables 4 and 10 (indices 3 and 9). */
export function yatiBreaks(yati: readonly number[] | undefined): Set<number> {
  const breaks = new Set<number>();
  let end = 0;
  for (const length of (yati ?? []).slice(0, -1)) {
    end += length;
    breaks.add(end - 1);
  }
  return breaks;
}

/** "fits", "1 fix", "3 fixes": the count of Piṅgala's corrections in a round. */
export function fixesText(fixes: number): string {
  if (fixes === 0) return "fits";
  return fixes === 1 ? "1 fix" : `${fixes} fixes`;
}
