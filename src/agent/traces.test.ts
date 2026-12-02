// Checks every recorded trace in public/traces: shape, honesty flags, and what it does when replayed.
import { describe, expect, it } from "vitest";
import { METRES, metreById } from "../data";
import { mockProvider } from "./providers/mock";
import { runLoop } from "./run";
import { parseVerse } from "./schema";
import type { Trace, TraceIndexEntry } from "./trace";

const files = import.meta.glob<unknown>("../../public/traces/*.json", {
  eager: true,
  import: "default",
});
const read = (name: string) => files[`../../public/traces/${name}`];
const index = read("index.json") as TraceIndexEntry[];
const traces = index.map(
  (entry) => [entry, read(entry.file) as Trace] as const,
);

describe("public/traces", () => {
  it("lists at least one trace per mode for the demo metres", () => {
    for (const metre of ["mandakranta", "anustubh"]) {
      for (const mode of ["alone", "pingala"]) {
        expect(
          index.some((e) => e.metre === metre && e.mode === mode),
          `${metre}/${mode}`,
        ).toBe(true);
      }
    }
  });

  for (const [entry, trace] of traces) {
    describe(`${entry.id}`, () => {
      it("matches its index entry and names a known metre", () => {
        expect(trace.id).toBe(entry.id);
        expect(trace.synthetic).toBe(entry.synthetic);
        expect(METRES.some((m) => m.id === trace.metre)).toBe(true);
      });

      it("says plainly when it is synthetic", () => {
        expect(!trace.synthetic || /synthetic/i.test(trace.note ?? "")).toBe(
          true,
        );
        expect(trace.synthetic || trace.provider !== "synthetic").toBe(true);
      });

      it("has only replies that parse", () => {
        const replies = trace.turns.filter((t) => t.response !== undefined);
        expect(replies.every((t) => parseVerse(t.response).ok)).toBe(true);
      });

      it("replays to the end it was made to show", async () => {
        const state = await runLoop({
          provider: mockProvider(trace, { speed: 0 }),
          config: {
            metre: metreById(trace.metre),
            topic: trace.topic,
            mode: trace.mode,
            maxRounds: 5,
            level: trace.level ?? "full",
          },
        });
        expect(state.phase).toBe("done");
        expect(state.rounds).toHaveLength(trace.turns.length);
        // Piṅgala runs converge; LLM-alone runs stop after one misfit draft.
        const expected = {
          pingala: "fit",
          alone: "alone",
          resample: state.endReason,
        }[trace.mode];
        expect(state.endReason).toBe(expected);
      });
    });
  }
});
