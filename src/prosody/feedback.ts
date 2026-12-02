// Feedback builder (HANDOFF §4.4): issues plus the plain-text block sent back to the LLM.
// The level option gives the study's feedback conditions (RESEARCH §5): F1 "binary", F2 "pattern", F3 "full".

import { matchPattern, requiredPattern } from "./match";
import { syllabify } from "./syllabify";
import { ProsodyInputError } from "./tokenize";
import type { Metre, Slot, Syllable, Weight } from "./types";

export type FeedbackLevel = "binary" | "pattern" | "full";

export interface WeightIssue {
  type: "weight";
  /** 0-based syllable position. */
  index: number;
  syllable: string;
  have: Weight;
  need: Weight;
  hint: string;
}

export type LengthIssue =
  | {
      type: "length";
      have: number;
      need: number;
      action: "add";
      at: number;
      weight: Slot;
    }
  | {
      type: "length";
      have: number;
      need: number;
      action: "remove";
      at: number;
      syllable: string;
    };

export interface InputIssue {
  type: "input";
  char: string;
  /** Position in normalizeIast(pada). */
  index: number;
}

export type Issue = WeightIssue | LengthIssue | InputIssue;

export interface PadaFeedback {
  /** 0-based. */
  padaIndex: number;
  fits: boolean;
  required: string;
  found: string;
  syllables: Syllable[];
  issues: Issue[];
  /** Block for the LLM; empty when the pāda fits. */
  text: string;
}

export interface VerseFeedback {
  fits: boolean;
  padas: PadaFeedback[];
  /** Blocks of the misfit pādas, separated by blank lines. */
  text: string;
}

export const HINTS: Readonly<Record<Weight, string>> = {
  G: "lengthen the vowel, add ṃ/ḥ, or follow it with a conjunct",
  L: "use a short vowel not followed by a conjunct or ṃ/ḥ",
};

const WEIGHT_NAMES: Readonly<Record<Weight, string>> = {
  L: "laghu",
  G: "guru",
};

export function padaFeedback(
  metre: Metre,
  padaIndex: number,
  pada: string,
  level: FeedbackLevel = "full",
): PadaFeedback {
  const required = requiredPattern(metre, padaIndex);
  const number = padaIndex + 1;

  let syllables: Syllable[];
  try {
    syllables = syllabify(pada);
  } catch (error) {
    if (!(error instanceof ProsodyInputError)) throw error;
    // Format feedback is the same at every level: it is about the script, not the metre.
    return {
      padaIndex,
      fits: false,
      required,
      found: "",
      syllables: [],
      issues: [{ type: "input", char: error.char, index: error.index }],
      text:
        `Pāda ${number} contains "${error.char}" at position ${error.index + 1}, which is not IAST. ` +
        "Write every pāda in IAST with diacritics, no Devanagari.",
    };
  }

  const found = syllables.map((s) => s.weight).join("");
  const match = matchPattern(required, found);
  const issues: Issue[] = match.lengthOk
    ? match.mismatches.map((index) =>
        weightIssue(syllables[index], required[index] as Weight),
      )
    : [lengthIssue(required, syllables)];

  const base = {
    padaIndex,
    fits: match.fits,
    required,
    found,
    syllables,
    issues,
  };
  if (match.fits) return { ...base, text: "" };

  const lines = [`Pāda ${number} does not fit ${metre.name}.`];
  if (level !== "binary") {
    lines.push(`Required: ${spaced(required)}`, `Yours:    ${spaced(found)}`);
  }
  if (level === "full") {
    lines.push(
      `Syllables: ${syllables.map((s) => s.text).join(" ")}`,
      ...issues.map(describeIssue),
    );
  }
  return { ...base, text: lines.join("\n") };
}

export function verseFeedback(
  metre: Metre,
  padas: readonly string[],
  level: FeedbackLevel = "full",
): VerseFeedback {
  const results = padas.map((pada, i) => padaFeedback(metre, i, pada, level));
  return {
    fits: results.every((r) => r.fits),
    padas: results,
    text: results
      .filter((r) => !r.fits)
      .map((r) => r.text)
      .join("\n\n"),
  };
}

export interface Alignment {
  action: "add" | "remove";
  /** Position in the required pattern. */
  required: number;
  /** Position in the found pattern. */
  found: number;
}

/**
 * Levenshtein alignment of two L/G strings of different lengths; returns the first insertion or deletion.
 * "?" slots match anything, and the final required slot matches the final found syllable whatever its weight.
 * Ties prefer matching, then a missing syllable, then an extra one.
 */
export function alignPatterns(
  required: string,
  found: string,
): Alignment | null {
  if (required.length === found.length) return null;
  const first = alignmentPath(required, found).find(
    (step) => step.op === "add" || step.op === "remove",
  );
  return first
    ? {
        action: first.op as "add" | "remove",
        required: first.required,
        found: first.found,
      }
    : null;
}

/**
 * One step of an alignment between a required pattern and a found one.
 * - match / sub: required[required] faces found[found] (sub when the weight is wrong)
 * - add: required[required] has no syllable; it belongs before found[found]
 * - remove: found[found] is extra
 */
export interface AlignStep {
  op: "match" | "sub" | "add" | "remove";
  required: number;
  found: number;
}

/**
 * Full alignment, used to line up columns and to count fitting syllables. Equal lengths align by position
 * (as matchPattern does). Otherwise Levenshtein over L/G: "?" slots match anything, and the final required slot
 * matches the final found syllable whatever its weight. Ties prefer matching, then a missing syllable, then an
 * extra one.
 */
export function alignmentPath(required: string, found: string): AlignStep[] {
  const n = required.length;
  const m = found.length;
  const cost = (i: number, j: number) =>
    required[i] === "?" ||
    required[i] === found[j] ||
    (i === n - 1 && j === m - 1)
      ? 0
      : 1;

  if (n === m) {
    return [...required].map((_, i) => ({
      op: cost(i, i) === 0 ? "match" : "sub",
      required: i,
      found: i,
    }));
  }

  // d[i][j] = cheapest alignment of required[i:] with found[j:].
  const d = Array.from({ length: n + 1 }, () =>
    new Array<number>(m + 1).fill(0),
  );
  for (let i = n; i >= 0; i--) {
    for (let j = m; j >= 0; j--) {
      if (i === n) d[i][j] = m - j;
      else if (j === m) d[i][j] = n - i;
      else
        d[i][j] = Math.min(
          cost(i, j) + d[i + 1][j + 1],
          1 + d[i + 1][j],
          1 + d[i][j + 1],
        );
    }
  }

  const steps: AlignStep[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && cost(i, j) + d[i + 1][j + 1] === d[i][j]) {
      steps.push({
        op: cost(i, j) === 0 ? "match" : "sub",
        required: i,
        found: j,
      });
      i++;
      j++;
    } else if (i < n && (j === m || 1 + d[i + 1][j] === d[i][j])) {
      steps.push({ op: "add", required: i, found: j });
      i++;
    } else {
      steps.push({ op: "remove", required: i, found: j });
      j++;
    }
  }
  return steps;
}

/** Syllables that fit their slot, after alignment: the "66 of 68" count. */
export function fittingSyllables(required: string, found: string): number {
  return alignmentPath(required, found).filter((step) => step.op === "match")
    .length;
}

function weightIssue(syllable: Syllable, need: Weight): WeightIssue {
  return {
    type: "weight",
    index: syllable.index,
    syllable: syllable.text,
    have: syllable.weight,
    need,
    hint: HINTS[need],
  };
}

function lengthIssue(
  required: string,
  syllables: readonly Syllable[],
): LengthIssue {
  const found = syllables.map((s) => s.weight).join("");
  const alignment = alignPatterns(required, found);
  const have = found.length;
  const need = required.length;
  if (!alignment) throw new Error("lengthIssue called with equal lengths");

  if (alignment.action === "add") {
    const at = alignment.required;
    const weight = (at === need - 1 ? "?" : required[at]) as Slot;
    return { type: "length", have, need, action: "add", at, weight };
  }
  const at = alignment.found;
  return {
    type: "length",
    have,
    need,
    action: "remove",
    at,
    syllable: syllables[at].text,
  };
}

function describeIssue(issue: Issue): string {
  switch (issue.type) {
    case "weight":
      return (
        `Fix syllable ${issue.index + 1} "${issue.syllable}": it is ${WEIGHT_NAMES[issue.have]}, ` +
        `must be ${WEIGHT_NAMES[issue.need]} (${issue.hint}).`
      );
    case "length": {
      const head = `It has ${plural(issue.have, "syllable")} but needs ${issue.need}.`;
      const diff = Math.abs(issue.need - issue.have);
      if (issue.action === "remove") {
        return diff === 1
          ? `${head} Remove syllable ${issue.at + 1} "${issue.syllable}".`
          : `${head} Remove ${diff} syllables, starting with syllable ${issue.at + 1} "${issue.syllable}".`;
      }
      const kind = issue.weight === "?" ? "" : `${WEIGHT_NAMES[issue.weight]} `;
      return diff === 1
        ? `${head} Add a ${kind}syllable at position ${issue.at + 1}.`
        : `${head} Add ${diff} syllables; the first missing one is a ${kind}syllable at position ${issue.at + 1}.`;
    }
    case "input":
      return `"${issue.char}" at position ${issue.index + 1} is not IAST.`;
  }
}

function spaced(pattern: string): string {
  return [...pattern].join(" ");
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
