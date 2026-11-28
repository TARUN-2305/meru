import { describe, expect, it } from "vitest";
import { classifyTaps, scoreTaps, splitThreshold } from "./tap";

/** Tap times from beat counts: [2, 1] → taps at 0, 2u, 3u. Jitter is deterministic. */
function tapsFrom(beats: number[], unit: number, jitter = 0): number[] {
  const times = [1000];
  beats.forEach((b, i) => {
    const wobble = jitter * (i % 2 === 0 ? 1 : -1);
    times.push(times[times.length - 1] + b * unit + wobble);
  });
  return times;
}

describe("splitThreshold", () => {
  it("splits short and long gaps at the largest ratio", () => {
    expect(splitThreshold([500, 250, 520, 480])).toBeCloseTo(
      Math.sqrt(250 * 480),
    );
  });

  it("returns null when every gap is about the same", () => {
    expect(splitThreshold([300, 320, 290, 310])).toBeNull();
  });
});

describe("classifyTaps", () => {
  it("reads Gītā 1.1 pāda 1 (GGGGLGGG) from a mostly-guru rhythm", () => {
    // The handoff's 1.5× median rule fails here: the median gap is a guru.
    const taps = tapsFrom([2, 2, 2, 2, 1, 2, 2], 250, 30);
    expect(classifyTaps(taps).join("")).toBe("GGGGLGGG");
  });

  it("reads a mostly-laghu pāda (LLGLLGLG)", () => {
    const taps = tapsFrom([1, 1, 2, 1, 1, 2, 1], 300, 25);
    expect(classifyTaps(taps).join("")).toBe("LLGLLGLG");
  });

  it("works at any tempo", () => {
    expect(classifyTaps(tapsFrom([1, 2, 1], 140)).join("")).toBe("LGLG");
    expect(classifyTaps(tapsFrom([1, 2, 1], 600)).join("")).toBe("LGLG");
  });

  it("counts the last tap as guru, by the pāda-end rule", () => {
    expect(classifyTaps([0])).toEqual(["G"]);
    expect(classifyTaps([])).toEqual([]);
  });

  it("falls back to an absolute 400 ms line when all gaps are equal", () => {
    expect(classifyTaps(tapsFrom([1, 1, 1], 250)).join("")).toBe("LLLG");
    expect(classifyTaps(tapsFrom([1, 1, 1], 520)).join("")).toBe("GGGG");
  });
});

describe("scoreTaps", () => {
  it("scores each syllable against the verse's pattern", () => {
    const taps = tapsFrom([2, 2, 2, 2, 1, 2, 1], 250); // last gap wrong
    const result = scoreTaps(taps, "GGGGLGGG");
    expect(result.weights.join("")).toBe("GGGGLGLG");
    expect(result.hits).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      false,
      true,
    ]);
    expect(result).toMatchObject({ score: 7, total: 8 });
  });

  it("counts missing taps as misses", () => {
    const result = scoreTaps(tapsFrom([2, 2], 250), "GGGGLGGG");
    expect(result.score).toBe(2); // the third tap is pattern position 3, which needs G by gap, but has none
    expect(result.hits.slice(3).every((hit) => !hit)).toBe(true);
  });

  it("ignores taps beyond the pāda", () => {
    const result = scoreTaps(tapsFrom([1, 1, 1, 1, 1], 250), "LLG");
    expect(result.total).toBe(3);
    expect(result.weights).toHaveLength(3);
  });
});
