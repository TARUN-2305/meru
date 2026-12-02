import { describe, expect, it } from "vitest";
import type { LoopState } from "../src/agent/loop";
import { VERSES } from "../src/data";
import {
  CONDITIONS,
  PILOT_METRES,
  RateGate,
  backoffMs,
  buildGrid,
  doneRunIds,
  recordOf,
  scoreScansion,
  summarise,
  weightRules,
  wilson,
  type RunRecord,
} from "./lib";
import benchModels from "./models.json";
import TOPICS from "./topics.json";
import { MODEL_ENTRIES } from "../worker/src/adapter";

describe("grid", () => {
  it("makes the 250-run pilot with unique ids", () => {
    const grid = buildGrid({
      models: benchModels.models.map((m) => m.id),
      metres: PILOT_METRES,
      topics: TOPICS.slice(0, 5),
    });
    expect(grid).toHaveLength(250);
    expect(new Set(grid.map((r) => r.runId)).size).toBe(250);
    expect(grid[0].runId).toBe("gemini-flash|anustubh|t0|B0");
  });

  it("uses only models that exist in worker/models.json, and ten topics", () => {
    const ids = MODEL_ENTRIES.map((m) => m.id);
    expect(benchModels.models.every((m) => ids.includes(m.id))).toBe(true);
    expect(TOPICS).toHaveLength(10);
  });

  it("gives every condition the same call budget except B0", () => {
    expect(CONDITIONS.B0.maxRounds).toBe(1);
    for (const id of ["B1", "F1", "F2", "F3"] as const) {
      expect(CONDITIONS[id].maxRounds).toBe(5);
    }
    expect([
      CONDITIONS.F1.level,
      CONDITIONS.F2.level,
      CONDITIONS.F3.level,
    ]).toEqual(["binary", "pattern", "full"]);
  });
});

describe("resuming", () => {
  it("reads finished run ids and skips a half-written last line", () => {
    const jsonl = '{"runId":"a"}\n{"runId":"b"}\n{"runId":"c';
    expect([...doneRunIds(jsonl)]).toEqual(["a", "b"]);
  });
});

describe("RateGate", () => {
  it("spaces calls by 60/rpm seconds and honours a pause", () => {
    const gate = new RateGate(6);
    expect(gate.reserve(0)).toBe(0);
    expect(gate.reserve(0)).toBe(10_000);
    expect(gate.reserve(25_000)).toBe(0);
    gate.pause(25_000, 60_000);
    expect(gate.reserve(30_000)).toBe(55_000);
  });

  it("backs off 20, 60 and 180 s", () => {
    expect([0, 1, 2].map(backoffMs)).toEqual([20_000, 60_000, 180_000]);
  });
});

describe("weightRules", () => {
  it("names the rule behind each syllable of Gītā 1.1, pāda 1", () => {
    const rules = weightRules("dharmakṣetre kurukṣetre").map(
      (r) => `${r.syllable.text}:${r.rule}`,
    );
    expect(rules).toEqual([
      "dhar:conjunct within a word",
      "mak:conjunct within a word",
      "ṣet:e, o, ai, au",
      "re:e, o, ai, au",
      "ku:short and open",
      "ruk:conjunct within a word",
      "ṣet:e, o, ai, au",
      "re:e, o, ai, au",
    ]);
  });

  it("separates conjuncts across words, anusvāra, and aspirates", () => {
    const rules = weightRules("kim prati").map((r) => r.rule);
    expect(rules[0]).toBe("conjunct across words");
    expect(weightRules("yuyutsavaḥ")[3].rule).toBe("anusvāra or visarga");
    expect(weightRules("adhika")[0].rule).toBe("aspirate counts as one");
  });
});

describe("scoreScansion", () => {
  it("scores a perfect answer and every verified verse against its stored scan", () => {
    for (const verse of VERSES) {
      verse.padas.forEach((pada) => {
        const natural = weightRules(pada)
          .map((r) => r.syllable.naturalWeight)
          .join("");
        expect(scoreScansion(pada, natural)).toMatchObject({
          errors: [],
          lengthOk: true,
        });
      });
    }
  });

  it("counts wrong and missing syllables, with their rules", () => {
    const score = scoreScansion("dharmakṣetre kurukṣetre", "G G G G G G");
    expect(score.correct).toBe(5);
    expect(score.lengthOk).toBe(false);
    expect(score.errors.map((e) => `${e.rule}/${e.got}`)).toEqual([
      "short and open/G",
      "e, o, ai, au/missing",
      "e, o, ai, au/missing",
    ]);
    expect(scoreScansion("ku", null).errors[0].got).toBe("missing");
  });
});

describe("summary statistics", () => {
  it("gives the Wilson interval", () => {
    const [lo, hi] = wilson(5, 10);
    expect(lo).toBeCloseTo(0.237, 3);
    expect(hi).toBeCloseTo(0.763, 3);
    expect(wilson(0, 0)).toEqual([0, 0]);
  });

  it("records a run and summarises by condition", () => {
    const round = (n: number, fitPadas: number, fitSyllables: number) => ({
      round: n,
      padas: ["a", "b", "c", "d"],
      gloss: "",
      fitPadas,
      fitSyllables,
      totalSyllables: 32,
      usage: { in: 100, out: 50 },
      latencyMs: 1000,
    });
    const state = {
      phase: "done",
      endReason: "fit",
      error: null,
      rounds: [round(1, 2, 28), round(2, 4, 32)],
    } as unknown as LoopState;
    const meta = {
      provider: "gemini",
      providerModel: "m",
      startedAt: "",
      finishedAt: "",
      calls: 2,
      retries: 0,
    };
    const spec = {
      runId: "x",
      model: "m",
      metre: "anustubh",
      topic: "t",
      topicIndex: 0,
      condition: "F3" as const,
    };
    const fit = recordOf(spec, state, meta);
    expect(fit).toMatchObject({
      fullFit: true,
      firstFitRound: 2,
      bestFit: 1,
      tokensIn: 200,
      tokensOut: 100,
    });
    const miss: RunRecord = {
      ...fit,
      runId: "y",
      fullFit: false,
      firstFitRound: null,
      bestFit: 0.5,
    };
    const [row] = summarise([fit, miss], (r) => r.condition);
    expect(row).toMatchObject({
      key: "F3",
      n: 2,
      fullFit: 0.5,
      meanBestFit: 0.75,
      meanRoundsToFit: 2,
    });
  });
});
