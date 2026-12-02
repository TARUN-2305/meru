// Prompts (HANDOFF §7.3). Keep the wording stable: the study compares runs across models, and the trace files record
// the exact messages sent.
import type { Metre } from "../prosody";

export const SYSTEM_PROMPT = [
  "You are a Sanskrit poet writing in IAST. You write one verse of four pādas in the metre given.",
  "Syllable weight rules: a syllable is guru (heavy) if its vowel is long (ā ī ū ṝ e ai o au), if it ends in ṃ or ḥ,",
  "or if its vowel is followed by two or more consonants, including across word boundaries. Otherwise it is laghu (light).",
  "Aspirates like kh, th, bh count as one consonant. The last syllable of each pāda may be either weight.",
  "Return only JSON matching the schema.",
].join("\n");

export const BAD_JSON_NUDGE = "Return only JSON matching the schema.";

const EXAMPLE =
  'Example of a scanned pāda: "dhar ma kṣe tre ku ruk ṣe tre" = G G G G L G G G.';

export function draftMessage(metre: Metre, topic: string): string {
  const lines: string[] = [];
  if (metre.kind === "fixed") {
    lines.push(
      `Metre: ${metre.name}. Each pāda has ${metre.syllables} syllables with this weight pattern (L = laghu, G = guru):`,
      spaced(metre.pattern),
    );
    const caesuras = caesuraPositions(metre.yati);
    if (caesuras.length > 0) {
      lines.push(`Caesura after syllables ${listOf(caesuras)}.`);
    }
  } else {
    lines.push(
      `Metre: ${metre.name}. Each pāda has ${metre.syllables} syllables with this weight pattern (L = laghu, G = guru, ? = either):`,
      `Pādas 1 and 3: ${spaced(metre.rule.odd)}`,
      `Pādas 2 and 4: ${spaced(metre.rule.even)}`,
    );
  }
  lines.push(EXAMPLE, `Topic: ${topic}`, "Write the verse.");
  return lines.join("\n");
}

/** The revision request: Piṅgala's feedback for the misfit pādas, then the instruction. */
export function reviseMessage(
  feedback: string,
  lockedPadaNumbers: readonly number[],
): string {
  const lines = [feedback, ""];
  if (lockedPadaNumbers.length > 0) {
    lines.push(`Locked pādas (they fit): ${listOf(lockedPadaNumbers)}.`);
  }
  lines.push(
    "Rewrite only the pādas listed. Keep the meaning. Keep locked pādas exactly as they are.",
  );
  return lines.join("\n");
}

/** 1-based syllable numbers after which a caesura falls: [4, 6, 7] gives 4 and 10. */
export function caesuraPositions(yati: readonly number[]): number[] {
  const positions: number[] = [];
  let end = 0;
  for (const length of yati.slice(0, -1)) {
    end += length;
    positions.push(end);
  }
  return positions;
}

function spaced(pattern: string): string {
  return [...pattern].join(" ");
}

function listOf(items: readonly number[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}
