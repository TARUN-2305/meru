// IAST tokenizer (HANDOFF §4.1). Port of tokenize() in docs/reference/prosody_ref.py, with one refinement:
// digraphs (kh, ai, …) never join across a word boundary, so "vāk hi" is k + h, and "rāma iti" keeps
// a and i as two vowels. Within a pāda, tokens still form one stream, because weight counts across words.

export type TokenKind = "V" | "C" | "M";

export interface Token {
  kind: TokenKind;
  text: string;
  /** Position in normalizeIast(input). */
  index: number;
}

export class ProsodyInputError extends Error {
  readonly char: string;
  /** Position of the character in normalizeIast(input). */
  readonly index: number;

  constructor(char: string, index: number) {
    super(`"${char}" at position ${index + 1} is not IAST.`);
    this.name = "ProsodyInputError";
    this.char = char;
    this.index = index;
  }
}

export const LONG_VOWELS: ReadonlySet<string> = new Set([
  "ā",
  "ī",
  "ū",
  "ṝ",
  "ḹ",
  "e",
  "ai",
  "o",
  "au",
]);
const SHORT_VOWELS = ["a", "i", "u", "ṛ", "ḷ"];
const CONSONANTS = [
  ...["kh", "gh", "ch", "jh", "ṭh", "ḍh", "th", "dh", "ph", "bh"],
  ...[
    "k",
    "g",
    "ṅ",
    "c",
    "j",
    "ñ",
    "ṭ",
    "ḍ",
    "ṇ",
    "t",
    "d",
    "n",
    "p",
    "b",
    "m",
  ],
  ...["y", "r", "l", "v", "ś", "ṣ", "s", "h"],
];
const MODIFIERS = ["ṃ", "ṁ", "ḥ"];

const byLengthDesc = (a: string, b: string) => b.length - a.length;
const INVENTORY: ReadonlyArray<readonly [TokenKind, readonly string[]]> = [
  ["V", [...LONG_VOWELS, ...SHORT_VOWELS].sort(byLengthDesc)],
  ["C", [...CONSONANTS].sort(byLengthDesc)],
  ["M", MODIFIERS],
];

/** Separators inside a pāda that are not letters to us: apostrophe (avagraha in IAST) and ऽ. */
const IGNORED_LETTERS = new Set(["'", "’", "‘", "ऽ"]);
const LETTER_OR_MARK = /[\p{L}\p{M}]/u;

/** NFC-normalises and lower-cases text. Error indices refer to this string. */
export function normalizeIast(text: string): string {
  return text.normalize("NFC").toLowerCase();
}

/**
 * Splits IAST text into vowel (V), consonant (C) and modifier (M: ṃ ṁ ḥ) tokens, longest match first.
 * Spaces, punctuation, digits, dandas and avagraha are skipped. Any other letter throws ProsodyInputError.
 */
export function tokenize(text: string): Token[] {
  const input = normalizeIast(text);
  const tokens: Token[] = [];
  let wordStart = 0;
  let index = 0;

  for (const char of input) {
    const isSeparator = !LETTER_OR_MARK.test(char) || IGNORED_LETTERS.has(char);
    if (isSeparator) {
      tokenizeWord(input, wordStart, index, tokens);
      wordStart = index + char.length;
    }
    index += char.length;
  }
  tokenizeWord(input, wordStart, input.length, tokens);
  return tokens;
}

function tokenizeWord(
  input: string,
  start: number,
  end: number,
  out: Token[],
): void {
  let i = start;
  while (i < end) {
    const match = matchAt(input, i, end);
    if (!match) {
      const char = String.fromCodePoint(input.codePointAt(i) ?? 0);
      throw new ProsodyInputError(char, i);
    }
    out.push({ kind: match[0], text: match[1], index: i });
    i += match[1].length;
  }
}

function matchAt(
  input: string,
  i: number,
  end: number,
): readonly [TokenKind, string] | undefined {
  for (const [kind, inventory] of INVENTORY) {
    const text = inventory.find(
      (t) => i + t.length <= end && input.startsWith(t, i),
    );
    if (text) return [kind, text];
  }
  return undefined;
}
