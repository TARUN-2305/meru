import { describe, expect, it } from "vitest";
import { METRES, VERSES, metreById } from "../data";
import { ganasToPattern, matraOf, patternToGanas } from "./gana";
import { matchPada, matchPattern, requiredPattern } from "./match";
import { uddishta } from "./pratyaya";
import { syllabify } from "./syllabify";

describe("metre data and gaṇas", () => {
  const fixed = METRES.filter((m) => m.kind === "fixed");

  it("expands every metre's gaṇas to its pattern and back", () => {
    for (const metre of fixed) {
      expect(ganasToPattern(metre.ganas), metre.id).toBe(metre.pattern);
      expect(patternToGanas(metre.pattern), metre.id).toEqual(metre.ganas);
    }
  });

  it("matches the stored mātrā count, prastāra row and size", () => {
    for (const metre of fixed) {
      expect(matraOf(metre.pattern), metre.id).toBe(metre.matra);
      expect(uddishta(metre.pattern), metre.id).toBe(metre.prastaraRow);
      expect(2 ** metre.syllables, metre.id).toBe(metre.prastaraSize);
    }
  });

  it("knows the gaṇa letters of HANDOFF §4.3", () => {
    expect(
      ganasToPattern(["y", "m", "t", "r", "j", "bh", "n", "s", "g", "l"]),
    ).toBe(
      "LGG" + "GGG" + "GGL" + "GLG" + "LGL" + "GLL" + "LLL" + "LLG" + "G" + "L",
    );
  });
});

describe("requiredPattern", () => {
  it("uses the odd/even anuṣṭubh templates for pādas 1, 3 and 2, 4", () => {
    const anustubh = metreById("anustubh");
    expect([0, 1, 2, 3].map((i) => requiredPattern(anustubh, i))).toEqual([
      "????LGG?",
      "????LGL?",
      "????LGG?",
      "????LGL?",
    ]);
  });

  it("uses the fixed pattern for every pāda of a fixed metre", () => {
    expect(requiredPattern(metreById("mandakranta"), 3)).toBe(
      "GGGGLLLLLGGLGGLGG",
    );
  });
});

describe("matchPattern", () => {
  it("ignores the final position and '?' slots", () => {
    expect(matchPattern("????LGG?", "LLLLLGGL").fits).toBe(true);
    expect(matchPattern("GGL", "GGG").fits).toBe(true);
  });

  it("reports weight mismatches by index when the length is right", () => {
    expect(matchPattern("GGLGG", "GLLLG")).toMatchObject({
      fits: false,
      lengthOk: true,
      mismatches: [1, 3],
    });
  });

  it("does not list weight mismatches when the length is wrong", () => {
    expect(matchPattern("GGLGG", "GGL")).toMatchObject({
      fits: false,
      lengthOk: false,
      mismatches: [],
    });
  });
});

describe("matchPada", () => {
  it("fits every pāda of every verified verse to its metre", () => {
    for (const verse of VERSES.filter((v) => v.verified)) {
      const metre = metreById(verse.metre);
      verse.padas.forEach((pada, i) => {
        expect(
          matchPada(metre, i, syllabify(pada)).fits,
          `${verse.id} pāda ${i + 1}`,
        ).toBe(true);
      });
    }
  });

  it("finds the one misfit in Meghadūta 1.1 with svādhikārāt → adhikārāt", () => {
    const result = matchPada(
      metreById("mandakranta"),
      0,
      syllabify("kaścit kāntāvirahaguruṇā adhikārāt pramattaḥ"),
    );
    expect(result).toMatchObject({
      fits: false,
      lengthOk: true,
      mismatches: [10],
    });
  });

  it("rejects an anuṣṭubh pāda that breaks the pathyā rule", () => {
    // Pāda 2 must have L G L at syllables 5-7; this one has L G G.
    expect(
      matchPada(metreById("anustubh"), 1, syllabify("samavetā yuyutsāvaḥ"))
        .fits,
    ).toBe(false);
  });
});
