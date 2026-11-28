// Syllabification and weight (HANDOFF §4.2). Port of syllabify() and scan() in docs/reference/prosody_ref.py.

import { LONG_VOWELS, tokenize, type Token } from "./tokenize";
import type { Syllable, Weight } from "./types";

const isConsonant = (t: Token) => t.kind === "C";
const isModifier = (t: Token) => t.kind === "M";

/**
 * Splits one pāda into syllables, one per vowel.
 * - Guru if the vowel is long, if ṃ or ḥ follows it, or if two or more consonants follow it (across words).
 *   A consonant after the last vowel also closes, and so lengthens, the last syllable.
 * - Between two vowels, one consonant starts the next syllable; of two or more, the first closes this one.
 *   (Display only: after ṃ or ḥ the whole cluster goes to the next syllable, giving "taḥ pra", not "taḥp ra".)
 * - The pāda-final syllable counts as guru for matching (`weight`); `naturalWeight` keeps its own weight.
 */
export function syllabify(pada: string): Syllable[] {
  const tokens = tokenize(pada);
  const vowels = tokens.flatMap((token, i) => (token.kind === "V" ? [i] : []));
  const syllables: Syllable[] = [];
  let onset = tokens.slice(0, vowels[0] ?? 0).filter(isConsonant);

  vowels.forEach((at, n) => {
    const isLast = n === vowels.length - 1;
    const following = tokens.slice(
      at + 1,
      isLast ? tokens.length : vowels[n + 1],
    );
    const mods = following.filter(isModifier);
    const cluster = following.filter(isConsonant);
    const vowel = tokens[at].text;

    const heavy =
      LONG_VOWELS.has(vowel) ||
      mods.length > 0 ||
      cluster.length >= 2 ||
      (isLast && cluster.length >= 1);
    const codaLength = isLast
      ? cluster.length
      : cluster.length >= 2 && mods.length === 0
        ? 1
        : 0;
    const natural: Weight = heavy ? "G" : "L";

    syllables.push({
      text: [...onset, tokens[at], ...mods, ...cluster.slice(0, codaLength)]
        .map((t) => t.text)
        .join(""),
      index: n,
      naturalWeight: natural,
      weight: isLast ? "G" : natural,
      padaFinal: isLast,
    });
    onset = cluster.slice(codaLength);
  });

  return syllables;
}

/** The L/G pattern of a pāda, with the pāda-final syllable counted as guru. */
export function scan(pada: string): string {
  return syllabify(pada)
    .map((s) => s.weight)
    .join("");
}
