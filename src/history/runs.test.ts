import { describe, expect, it } from "vitest";
import type { Mode } from "../agent/loop";
import { mockProvider } from "../agent/providers/mock";
import { recordingProvider } from "../agent/providers/recording";
import { ProviderError, type LLMProvider } from "../agent/providers/types";
import { runLoop } from "../agent/run";
import type { Trace, TraceTurn } from "../agent/trace";
import { metreById } from "../data";
import {
  groupByDay,
  parseSavedRuns,
  runResult,
  savedRunOf,
  sideResult,
  type SavedRun,
} from "./runs";

const files = import.meta.glob<unknown>("../../public/traces/*.json", {
  eager: true,
  import: "default",
});
const trace = (name: string) => files[`../../public/traces/${name}`] as Trace;

const MODEL = { id: "gemini-flash-lite", label: "Gemini 3.5 Flash-Lite" };

/** Runs the loop against a provider while recording, as Compose does for a live run. */
async function recordRun(inner: LLMProvider, mode: Mode, maxRounds = 5) {
  const turns: TraceTurn[] = [];
  let round = 1;
  const state = await runLoop({
    provider: recordingProvider(inner, turns, () => round),
    config: {
      metre: metreById("mandakranta"),
      topic: "Rain on the lake",
      mode,
      maxRounds,
      level: "full",
    },
    onState: (s) => {
      round = s.rounds.length + 1;
    },
  });
  return { state, turns };
}

describe("savedRunOf", () => {
  it("keeps the final state and a trace that replays to the same rounds", async () => {
    const ran = await recordRun(
      mockProvider(trace("synthetic-mandakranta-pingala.json"), { speed: 0 }),
      "pingala",
    );
    const saved = savedRunOf({
      id: "abc",
      savedAt: new Date("2026-12-08T10:00:00Z"),
      choice: "pingala",
      model: MODEL,
      sides: { pingala: ran },
    });
    expect(saved).not.toBeNull();
    const side = saved!.sides.pingala!;
    expect(saved!.metre).toBe("mandakranta");
    expect(saved!.topic).toBe("Rain on the lake");
    expect(side.state).toBe(ran.state);
    expect(side.trace.turns.map((t) => t.round)).toEqual(
      ran.turns.map((t) => t.round),
    );
    expect(side.trace.outcome?.fitSyllables).toEqual(
      ran.state.rounds.map((r) => r.fitSyllables),
    );

    const replay = await recordRun(
      mockProvider(side.trace, { speed: 0 }),
      "pingala",
    );
    expect(replay.state.phase).toBe(side.trace.outcome?.phase);
    expect(replay.state.endReason).toBe(side.trace.outcome?.endReason);
    expect(replay.state.rounds.map((r) => r.padas)).toEqual(
      ran.state.rounds.map((r) => r.padas),
    );
  });

  it("records a failed call as an error turn", async () => {
    const failing: LLMProvider = {
      id: "proxy",
      label: "x",
      generate: () =>
        Promise.reject(new ProviderError("rate_limited", "Slow down.")),
    };
    const ran = await recordRun(failing, "pingala");
    expect(ran.turns).toHaveLength(1);
    expect(ran.turns[0].error).toEqual({
      kind: "rate_limited",
      message: "Slow down.",
    });
    const saved = savedRunOf({
      id: "e",
      savedAt: new Date(),
      choice: "pingala",
      model: MODEL,
      sides: { pingala: ran },
    });
    expect(sideResult(saved!.sides.pingala!.state)).toBe(
      "Failed before a draft",
    );
  });

  it("keeps nothing when no side got a round or an error", () => {
    expect(
      savedRunOf({
        id: "n",
        savedAt: new Date(),
        choice: "alone",
        model: MODEL,
        sides: {},
      }),
    ).toBeNull();
  });
});

describe("results", () => {
  it("says how each side ended", async () => {
    const pingala = await recordRun(
      mockProvider(trace("synthetic-mandakranta-pingala.json"), { speed: 0 }),
      "pingala",
    );
    const alone = await recordRun(
      mockProvider(trace("synthetic-mandakranta-alone.json"), { speed: 0 }),
      "alone",
    );
    const n = pingala.state.rounds.length;
    expect(sideResult(pingala.state)).toBe(
      `Fits after ${n === 1 ? "1 round" : `${n} rounds`}`,
    );
    expect(sideResult(alone.state)).toMatch(
      /^One draft: \d+ of 68 syllables fit$/,
    );
    const duel = savedRunOf({
      id: "d",
      savedAt: new Date(),
      choice: "duel",
      model: MODEL,
      sides: { alone, pingala },
    })!;
    expect(runResult(duel)).toMatch(
      /^LLM alone: One draft.* · LLM \+ Piṅgala: Fits/,
    );
  });
});

describe("groupByDay", () => {
  const at = (iso: string, id = iso) => ({ id, savedAt: iso }) as SavedRun;
  it("groups newest first like a chat list", () => {
    const now = new Date(2026, 11, 8, 15, 0);
    const local = (d: number, h = 9) => new Date(2026, 11, d, h).toISOString();
    const groups = groupByDay(
      [
        at(local(1)),
        at(local(8, 14)),
        at(local(7)),
        at(new Date(2026, 9, 3).toISOString()),
        at(local(8, 8)),
      ],
      now,
    );
    expect(groups.map((g) => [g.label, g.runs.length])).toEqual([
      ["Today", 2],
      ["Yesterday", 1],
      ["Previous 7 days", 1],
      ["October 2026", 1],
    ]);
    expect(groups[0].runs[0].savedAt).toBe(local(8, 14));
  });
});

describe("parseSavedRuns", () => {
  it("accepts one run or a list, and refuses other files", async () => {
    const ran = await recordRun(
      mockProvider(trace("synthetic-mandakranta-alone.json"), { speed: 0 }),
      "alone",
    );
    const run = savedRunOf({
      id: "p",
      savedAt: new Date(),
      choice: "alone",
      model: MODEL,
      sides: { alone: ran },
    })!;
    const roundTrip = JSON.parse(JSON.stringify(run));
    expect(parseSavedRuns(roundTrip)).toEqual([roundTrip]);
    expect(parseSavedRuns([roundTrip, roundTrip])).toHaveLength(2);
    expect(() => parseSavedRuns({ hello: 1 })).toThrow(/isn't a Meru run/);
    expect(() =>
      parseSavedRuns(trace("synthetic-anustubh-alone.json")),
    ).toThrow(/isn't a Meru run/);
    expect(() => parseSavedRuns([])).toThrow(/no runs/);
  });
});
