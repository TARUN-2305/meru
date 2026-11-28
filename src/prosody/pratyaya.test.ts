import { describe, expect, it } from "vitest";
import vectors from "../data/test-vectors.json";
import {
  binaryValue,
  matraCount,
  matraPatterns,
  meru,
  nashta,
  prastara,
  uddishta,
} from "./pratyaya";

describe("prastara (test-vectors.json)", () => {
  for (const [n, rows] of Object.entries(vectors.prastara)) {
    it(`lists all ${rows.length} patterns of length ${n}`, () => {
      expect(prastara(Number(n))).toEqual(rows);
    });
  }

  it("starts with all-guru and ends with all-laghu", () => {
    const rows = prastara(6);
    expect(rows[0]).toBe("GGGGGG");
    expect(rows.at(-1)).toBe("LLLLLL");
  });
});

describe("uddishta (test-vectors.json)", () => {
  for (const { pattern, row, binaryLsbLeft } of vectors.uddishta) {
    it(`puts ${pattern} at row ${row}`, () => {
      expect(uddishta(pattern)).toBe(row);
      expect(binaryValue(pattern)).toBe(binaryLsbLeft);
    });
  }

  it("places mandākrāntā at row 18,929 of 131,072", () => {
    expect(uddishta("GGGGLLLLLGGLGGLGG")).toBe(18929);
    expect(2 ** 17).toBe(131072);
  });
});

describe("nashta (test-vectors.json)", () => {
  for (const { n, row, pattern } of vectors.nashta) {
    it(`finds row ${row} of length ${n} as ${pattern}`, () => {
      expect(nashta(n, row)).toBe(pattern);
    });
  }

  it("rejects rows outside 1…2ⁿ", () => {
    expect(() => nashta(3, 0)).toThrow(RangeError);
    expect(() => nashta(3, 9)).toThrow(RangeError);
  });
});

describe("invariants for n ≤ 8", () => {
  it("uddiṣṭa is the binary value plus one, and naṣṭa inverts it", () => {
    for (let n = 1; n <= 8; n++) {
      prastara(n).forEach((pattern, i) => {
        const row = i + 1;
        expect(uddishta(pattern)).toBe(row);
        expect(binaryValue(pattern) + 1).toBe(row);
        expect(nashta(n, row)).toBe(pattern);
      });
    }
  });

  it("meru row n counts the n-syllable patterns by their number of laghus", () => {
    for (let n = 1; n <= 8; n++) {
      const counts = new Array<number>(n + 1).fill(0);
      for (const pattern of prastara(n)) {
        counts[[...pattern].filter((c) => c === "L").length]++;
      }
      expect(meru(n)).toEqual(counts);
    }
  });
});

describe("meru (test-vectors.json)", () => {
  for (const [n, row] of Object.entries(vectors.meru)) {
    it(`builds row ${n}`, () => {
      expect(meru(Number(n))).toEqual(row);
    });
  }
});

describe("mātrā-meru (test-vectors.json)", () => {
  for (const [m, { count }] of Object.entries(vectors.matraMeru)) {
    it(`counts ${count} patterns of ${m} beats`, () => {
      expect(matraCount(Number(m))).toBe(count);
      expect(matraPatterns(Number(m))).toHaveLength(count);
    });
  }

  // The vectors list the patterns themselves only for small m.
  const listed = Object.entries(vectors.matraMeru).flatMap(([m, entry]) =>
    entry.patterns ? [[Number(m), entry.patterns] as const] : [],
  );
  for (const [m, patterns] of listed) {
    it(`lists the ${patterns.length} patterns of ${m} beats in order`, () => {
      expect(matraPatterns(m)).toEqual(patterns);
    });
  }

  it("gives 1, 2, 3, 5, 8, 13, 21, 34 for m = 1…8", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(matraCount)).toEqual([
      1, 2, 3, 5, 8, 13, 21, 34,
    ]);
  });
});
