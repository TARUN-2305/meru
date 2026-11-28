import { describe, expect, it } from "vitest";
import { scoreTaps } from "../../audio/tap";
import { addTap, syllableStates, type Moment } from "./moment";

const LENGTHS = [3, 2];

describe("syllableStates", () => {
  it("cuts syllables up to the stylus and leaves the rest as grooves", () => {
    const states = syllableStates(
      { kind: "incise", index: 3, audible: false },
      LENGTHS,
    );
    expect(states.map((p) => p.map((s) => s.ink))).toEqual([
      ["cut", "cut", "cut"],
      ["cut", "groove"],
    ]);
    expect(states[1][0].sounding).toBe(true);
    expect(states.flat().filter((s) => s.sounding)).toHaveLength(1);
  });

  it("inks everything at rest and during the rub", () => {
    for (const moment of [{ kind: "rest" }, { kind: "rub" }] as Moment[]) {
      expect(
        syllableStates(moment, LENGTHS)
          .flat()
          .every((s) => s.ink === "inked"),
      ).toBe(true);
    }
  });

  it("lights the last tapped syllable of the chosen pāda only", () => {
    const states = syllableStates(
      { kind: "tap", pada: 1, taps: [0], source: "keys" },
      LENGTHS,
    );
    expect(states[1].map((s) => s.sounding)).toEqual([true, false]);
    expect(states[0].some((s) => s.sounding)).toBe(false);
  });

  it("marks hits and misses on the scored pāda", () => {
    const result = scoreTaps([0, 500, 750], "GLG");
    const states = syllableStates({ kind: "scored", pada: 0, result }, LENGTHS);
    expect(states[0].map((s) => s.tap)).toEqual(["hit", "hit", "hit"]);
    expect(states[1].every((s) => s.tap === undefined)).toBe(true);
  });
});

describe("addTap", () => {
  it("collects taps until the pāda is complete", () => {
    let moment: Moment | null = {
      kind: "tap",
      pada: 0,
      taps: [],
      source: "keys",
    };
    moment = addTap(moment, 0, 3);
    moment = addTap(moment!, 400, 3);
    expect(moment).toMatchObject({ taps: [0, 400] });
    expect(addTap(moment!, 600, 3)).toBeNull();
  });
});
