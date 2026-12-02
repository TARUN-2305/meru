// The JSON the model must return (HANDOFF §7.2), sent to providers as the response schema.

export const VERSE_SCHEMA = {
  type: "object",
  properties: {
    padas: {
      type: "array",
      items: { type: "string" },
      minItems: 4,
      maxItems: 4,
      description:
        "Four lines of Sanskrit in IAST with diacritics. No Devanagari.",
    },
    gloss: {
      type: "string",
      description: "Plain English translation, one sentence per pāda.",
    },
  },
  required: ["padas", "gloss"],
} as const;

export interface VerseResponse {
  padas: string[];
  gloss: string;
}

export type ParseResult =
  { ok: true; value: VerseResponse } | { ok: false; message: string };

/** Validates a reply. Accepts an object or a JSON string; never trusts a provider's schema enforcement. */
export function parseVerse(json: unknown): ParseResult {
  let value = json;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return { ok: false, message: "The reply was not JSON." };
    }
  }
  if (typeof value !== "object" || value === null) {
    return { ok: false, message: "The reply was not a JSON object." };
  }
  const { padas, gloss } = value as Record<string, unknown>;
  if (
    !Array.isArray(padas) ||
    padas.length !== 4 ||
    !padas.every((p) => typeof p === "string" && p.trim() !== "")
  ) {
    return {
      ok: false,
      message: "The reply needs exactly four non-empty pādas.",
    };
  }
  if (typeof gloss !== "string") {
    return { ok: false, message: "The reply needs a gloss string." };
  }
  return {
    ok: true,
    value: { padas: padas.map((p: string) => p.trim()), gloss: gloss.trim() },
  };
}
