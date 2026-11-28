import { describe, expect, it } from "vitest";
import { scan } from "../prosody";
import {
  SCAN_TIMING,
  TONES,
  indexAt,
  scheduleRhythm,
  totalDuration,
} from "./rhythm";

describe("scheduleRhythm", () => {
  it("gives laghu one beat and guru two, back to back (HANDOFF §5.5)", () => {
    const events = scheduleRhythm(["G", "L", "G"], SCAN_TIMING);
    expect(events.map((e) => [e.startMs, e.durationMs])).toEqual([
      [0, 360],
      [360, 180],
      [540, 360],
    ]);
    expect(totalDuration(events)).toBe(900);
  });

  it("uses the 660 Hz blip for laghu and the 440 Hz tone for guru", () => {
    const [guru, laghu] = scheduleRhythm(["G", "L"]);
    expect([guru.frequency, laghu.frequency]).toEqual([440, 660]);
    expect(TONES.L.toneMs).toBeLessThan(TONES.G.toneMs);
    expect(laghu.toneMs).toBeLessThan(laghu.durationMs);
  });

  it("schedules Gītā 1.1 pāda 1 in 2.7 s at scan tempo", () => {
    const weights = [...scan("dharmakṣetre kurukṣetre")] as ("L" | "G")[];
    expect(totalDuration(scheduleRhythm(weights, SCAN_TIMING))).toBe(
      7 * 360 + 180,
    );
  });
});

describe("indexAt", () => {
  const events = scheduleRhythm(["G", "L", "G"], SCAN_TIMING);

  it("finds the sounding syllable", () => {
    expect(indexAt(events, 0)).toBe(0);
    expect(indexAt(events, 359)).toBe(0);
    expect(indexAt(events, 360)).toBe(1);
    expect(indexAt(events, 600)).toBe(2);
  });

  it("returns -1 before the start and the count after the end", () => {
    expect(indexAt(events, -5)).toBe(-1);
    expect(indexAt(events, 900)).toBe(3);
  });
});
