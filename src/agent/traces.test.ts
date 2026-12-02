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

      it("has only replies that parse, unless it is a real recording", () => {
        // A real model may send a malformed reply; the loop retries it once, and the replay must do the same.
        const replies = trace.turns.filter((t) => t.response !== undefined);
        expect(
          !trace.synthetic || replies.every((t) => parseVerse(t.response).ok),
        ).toBe(true);
      });

      it("records real runs truthfully", () => {
        expect(
          trace.synthetic ||
            (trace.outcome !== undefined &&
              trace.label !== undefined &&
              /model output/i.test(trace.note ?? "")),
        ).toBe(true);
      });

      it("replays to the end it was made to show", async () => {
        const state = await runLoop({
          provider: mockProvider(trace, { speed: 0 }),
          config: {
            metre: metreById(trace.metre),
            topic: trace.topic,
            mode: trace.mode,
            maxRounds: trace.maxRounds ?? 5,
            level: trace.level ?? "full",
          },
        });
        const actual = {
          phase: state.phase,
          endReason: state.endReason,
          fitSyllables: state.rounds.map((r) => r.fitSyllables),
        };
        // A real recording replays exactly as the live run ended. Synthetic Piṅgala runs converge, one round per
        // turn; synthetic LLM-alone runs stop after one misfit draft.
        const expected = trace.outcome ?? {
          phase: "done",
          endReason: {
            pingala: "fit",
            alone: "alone",
            resample: state.endReason,
          }[trace.mode],
          fitSyllables: actual.fitSyllables.slice(0, trace.turns.length),
        };
        expect(actual).toEqual(expected);
        expect(
          trace.outcome !== undefined ||
            state.rounds.length === trace.turns.length,
        ).toBe(true);
      });
    });
  }
});
