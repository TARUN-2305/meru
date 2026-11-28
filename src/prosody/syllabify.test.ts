import { describe, expect, it } from "vitest";
import { VERSES } from "../data";
import vectors from "../data/test-vectors.json";
import { scan, syllabify } from "./syllabify";
import { ProsodyInputError, tokenize } from "./tokenize";

describe("tokenize", () => {
  it("reads aspirates and diphthongs as single tokens", () => {
    expect(tokenize("bhaktaiḥ").map((t) => `${t.kind}:${t.text}`)).toEqual([
      "C:bh",
      "V:a",
      "C:k",
      "C:t",
      "V:ai",
      "M:ḥ",
    ]);
  });

  it("ignores spaces, punctuation, dandas, digits and avagraha", () => {
    const tokens = tokenize("yo'ntaḥ, 1.1 । ऽ");
    expect(tokens.map((t) => t.text).join("")).toBe("yontaḥ");
  });

  it("normalises case and decomposed diacritics (NFC)", () => {
    const decomposed = "Ka" + String.fromCharCode(0x0304); // a + combining macron
    expect(tokenize(decomposed).map((t) => t.text)).toEqual(["k", "ā"]);
  });

  it("never joins a digraph or diphthong across a word boundary", () => {
    expect(tokenize("vāk hi").map((t) => t.text)).toEqual([
      "v",
      "ā",
      "k",
      "h",
      "i",
    ]);
    expect(tokenize("rāma iti").map((t) => t.text)).toEqual([
      "r",
      "ā",
      "m",
      "a",
      "i",
      "t",
      "i",
    ]);
  });

  it("throws ProsodyInputError with the character and its index", () => {
    expect(() => tokenize("dharma fa")).toThrow(ProsodyInputError);
    expect(() => tokenize("dharma fa")).toThrow(
      expect.objectContaining({ char: "f", index: 7 }),
    );
  });

  it("rejects Devanagari letters instead of silently dropping them", () => {
    expect(() => tokenize("धर्म")).toThrow(ProsodyInputError);
  });
});

describe("scan (test-vectors.json)", () => {
  for (const { input, expected } of vectors.scan) {
    it(`scans "${input}"`, () => {
      expect(scan(input)).toBe(expected);
    });
  }
});

describe("scan (every pāda of every verified verse)", () => {
  for (const verse of VERSES.filter((v) => v.verified)) {
    it(`scans ${verse.id} to its stored patterns`, () => {
      expect(verse.padas.map(scan)).toEqual(verse.scan);
    });
  }
});

describe("syllabify", () => {
  it("splits Meghadūta 1.1 (edited) into the syllables of HANDOFF §4.4", () => {
    const syllables = syllabify("kaścit kāntāvirahaguruṇā adhikārāt pramattaḥ");
    expect(syllables.map((s) => s.text).join(" ")).toBe(
      "kaś cit kān tā vi ra ha gu ru ṇā a dhi kā rāt pra mat taḥ",
    );
    expect(syllables[10]).toMatchObject({ text: "a", index: 10, weight: "L" });
  });

  it("applies the pāda-final rule and marks the last syllable", () => {
    const syllables = syllabify("kim akurvata sañjaya");
    const last = syllables.at(-1);
    expect(last).toMatchObject({
      text: "ya",
      naturalWeight: "L",
      weight: "G",
      padaFinal: true,
    });
    expect(syllables.filter((s) => s.padaFinal)).toHaveLength(1);
  });

  it("makes a syllable heavy for a long vowel, ṃ/ḥ, or a following conjunct", () => {
    const weights = (text: string) =>
      syllabify(text)
        .map((s) => s.naturalWeight)
        .join("");
    expect(weights("rāma")).toBe("GL");
    expect(weights("rāmaṃ")).toBe("GG");
    expect(weights("dharma")).toBe("GL");
    expect(weights("dhanam")).toBe("LG"); // pāda-final consonant closes the last syllable
    expect(weights("sukha")).toBe("LL"); // kh is one consonant
    expect(weights("deva")).toBe("GL"); // e is always long
  });

  it("counts conjuncts across word boundaries", () => {
    expect(scan("yakṣaś cakre")).toBe("GGGG");
  });

  it("keeps the cluster after ṃ or ḥ with the next syllable in the display text", () => {
    const texts = syllabify("yo'ntaḥ praviśya").map((s) => s.text);
    expect(texts).toEqual(["yon", "taḥ", "pra", "viś", "ya"]);
  });

  it("returns no syllables for text without vowels", () => {
    expect(syllabify("")).toEqual([]);
    expect(syllabify("  ,  ")).toEqual([]);
  });
});
