import { describe, expect, it } from "vitest";
import { metreById } from "../data";
import {
  alignPatterns,
  alignmentPath,
  fittingSyllables,
  padaFeedback,
  verseFeedback,
} from "./feedback";

const MANDAKRANTA = metreById("mandakranta");
const EDITED = "kaścit kāntāvirahaguruṇā adhikārāt pramattaḥ";

describe("padaFeedback", () => {
  it("produces the exact LLM block of HANDOFF §4.4", () => {
    const result = padaFeedback(MANDAKRANTA, 0, EDITED);
    expect(result.fits).toBe(false);
    expect(result.issues).toEqual([
      {
        type: "weight",
        index: 10,
        syllable: "a",
        have: "L",
        need: "G",
        hint: "lengthen the vowel, add ṃ/ḥ, or follow it with a conjunct",
      },
    ]);
    expect(result.text).toBe(
      [
        "Pāda 1 does not fit mandākrāntā.",
        "Required: G G G G L L L L L G G L G G L G G",
        "Yours:    G G G G L L L L L G L L G G L G G",
        "Syllables: kaś cit kān tā vi ra ha gu ru ṇā a dhi kā rāt pra mat taḥ",
        'Fix syllable 11 "a": it is laghu, must be guru (lengthen the vowel, add ṃ/ḥ, or follow it with a conjunct).',
      ].join("\n"),
    );
  });

  it("gives the laghu hint when a guru must become light", () => {
    // Pāda 2 of the Gītā verse with syllable 7 made heavy.
    const result = padaFeedback(
      metreById("anustubh"),
      1,
      "samavetā yuyutsāvaḥ",
    );
    expect(result.issues).toEqual([
      {
        type: "weight",
        index: 6,
        syllable: "sā",
        have: "G",
        need: "L",
        hint: "use a short vowel not followed by a conjunct or ṃ/ḥ",
      },
    ]);
  });

  it("returns no issues and no text when the pāda fits", () => {
    const result = padaFeedback(
      MANDAKRANTA,
      0,
      "kaścit kāntāvirahaguruṇā svādhikārāt pramattaḥ",
    );
    expect(result).toMatchObject({ fits: true, issues: [], text: "" });
  });

  it("reports a missing syllable with its position and weight", () => {
    // svādhikārāt → dhikārāt drops the guru at syllable 11.
    const result = padaFeedback(
      MANDAKRANTA,
      0,
      "kaścit kāntāvirahaguruṇā dhikārāt pramattaḥ",
    );
    expect(result.issues).toEqual([
      {
        type: "length",
        have: 16,
        need: 17,
        action: "add",
        at: 10,
        weight: "G",
      },
    ]);
    expect(result.text.split("\n").at(-1)).toBe(
      "It has 16 syllables but needs 17. Add a guru syllable at position 11.",
    );
  });

  it("reports an extra syllable with the one to remove", () => {
    const result = padaFeedback(
      metreById("anustubh"),
      0,
      "dharmakṣetre kurukṣetre ca",
    );
    expect(result.issues).toEqual([
      {
        type: "length",
        have: 9,
        need: 8,
        action: "remove",
        at: 8,
        syllable: "ca",
      },
    ]);
    expect(result.text.split("\n").at(-1)).toBe(
      'It has 9 syllables but needs 8. Remove syllable 9 "ca".',
    );
  });

  it("turns non-IAST input into an issue instead of throwing", () => {
    const result = padaFeedback(MANDAKRANTA, 2, "धर्मक्षेत्रे");
    expect(result.fits).toBe(false);
    expect(result.issues[0]).toMatchObject({
      type: "input",
      char: "ध",
      index: 0,
    });
    expect(result.text).toBe(
      'Pāda 3 contains "ध" at position 1, which is not IAST. Write every pāda in IAST with diacritics, no Devanagari.',
    );
  });

  it("supports the three feedback levels used by the study (RESEARCH §5)", () => {
    const binary = padaFeedback(MANDAKRANTA, 0, EDITED, "binary").text;
    const pattern = padaFeedback(MANDAKRANTA, 0, EDITED, "pattern").text;
    const full = padaFeedback(MANDAKRANTA, 0, EDITED, "full").text;
    expect(binary).toBe("Pāda 1 does not fit mandākrāntā.");
    expect(pattern.split("\n")).toHaveLength(3);
    expect(pattern.startsWith(binary)).toBe(true);
    expect(full.startsWith(pattern)).toBe(true);
  });
});

describe("verseFeedback", () => {
  it("joins the blocks of misfit pādas only", () => {
    const result = verseFeedback(MANDAKRANTA, [
      "kaścit kāntāvirahaguruṇā svādhikārāt pramattaḥ",
      "śāpenāstaṅgamitamahimā varṣabhogyeṇa bhartuḥ",
      EDITED,
      "snigdhacchāyātaruṣu vasatiṃ rāmagiryāśrameṣu",
    ]);
    expect(result.fits).toBe(false);
    expect(result.padas.map((p) => p.fits)).toEqual([true, true, false, true]);
    expect(result.text.startsWith("Pāda 3 does not fit mandākrāntā.")).toBe(
      true,
    );
    expect(result.text).not.toContain("Pāda 1");
  });
});

describe("alignPatterns", () => {
  it("finds the first missing slot", () => {
    expect(alignPatterns("GGLGG", "GGGG")).toEqual({
      action: "add",
      required: 2,
      found: 2,
    });
  });

  it("finds the first extra syllable", () => {
    expect(alignPatterns("GGG", "GGLG")).toEqual({
      action: "remove",
      required: 2,
      found: 2,
    });
  });

  it("returns null when the lengths match", () => {
    expect(alignPatterns("GLG", "GGG")).toBeNull();
  });
});

describe("alignmentPath", () => {
  const ops = (required: string, found: string) =>
    alignmentPath(required, found).map((s) => s.op);

  it("aligns equal lengths by position, final slot free", () => {
    expect(ops("GLG", "GGL")).toEqual(["match", "sub", "match"]);
  });

  it("places a ghost slot where a syllable is missing", () => {
    expect(alignmentPath("GGLGG", "GGGG")).toEqual([
      { op: "match", required: 0, found: 0 },
      { op: "match", required: 1, found: 1 },
      { op: "add", required: 2, found: 2 },
      { op: "match", required: 3, found: 2 },
      { op: "match", required: 4, found: 3 },
    ]);
  });

  it("marks an extra syllable", () => {
    expect(ops("GGG", "GGLG")).toEqual(["match", "match", "remove", "match"]);
  });

  it("covers every required slot and every found syllable once", () => {
    const steps = alignmentPath("GGGGLLLLLGGLGGLGG", "GGGGLLLLGLGGLGGG");
    expect(steps.filter((s) => s.op !== "remove")).toHaveLength(17);
    expect(steps.filter((s) => s.op !== "add")).toHaveLength(16);
  });
});

describe("fittingSyllables", () => {
  it("counts aligned syllables of the right weight", () => {
    expect(fittingSyllables("GGGGLLLLLGGLGGLGG", "GGGGLLLLLGLLGGLGG")).toBe(16);
    expect(fittingSyllables("GGLGG", "GGGG")).toBe(4);
    expect(fittingSyllables("????LGG?", "")).toBe(0);
  });
});
