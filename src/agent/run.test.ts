import { describe, expect, it, vi } from "vitest";
import { metreById } from "../data";
import type { LoopConfig } from "./loop";
import {
  ProviderError,
  type GenerateRequest,
  type LLMProvider,
} from "./providers/types";
import { runLoop } from "./run";

const GOOD = [
  "kaścit kāntāvirahaguruṇā svādhikārāt pramattaḥ",
  "śāpenāstaṅgamitamahimā varṣabhogyeṇa bhartuḥ",
  "yakṣaś cakre janakatanayāsnānapuṇyodakeṣu",
  "snigdhacchāyātaruṣu vasatiṃ rāmagiryāśrameṣu",
];
const MISFIT = [
  "kaścit kāntāvirahaguruṇā adhikārāt pramattaḥ",
  ...GOOD.slice(1),
];

const CONFIG: LoopConfig = {
  metre: metreById("mandakranta"),
  topic: "A cloud carries a message",
  mode: "pingala",
  maxRounds: 5,
  level: "full",
};

type Reply = unknown | Error | "hang";

/** A provider that answers from a script, and records each request. */
function scripted(replies: Reply[]) {
  const calls: GenerateRequest[] = [];
  const provider: LLMProvider = {
    id: "mock",
    label: "Scripted",
    generate(request) {
      calls.push(request);
      const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
      if (reply === "hang") {
        return new Promise((_, reject) =>
          request.signal.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          ),
        );
      }
      if (reply instanceof Error) return Promise.reject(reply);
      return Promise.resolve({ json: reply });
    },
  };
  return { provider, calls };
}

describe("runLoop", () => {
  it("revises until every pāda fits, waiting for each scan", async () => {
    const { provider, calls } = scripted([
      { padas: MISFIT, gloss: "first" },
      { padas: GOOD, gloss: "second" },
    ]);
    const afterScore = vi.fn<() => Promise<void>>(() => Promise.resolve());
    const state = await runLoop({ provider, config: CONFIG, afterScore });
    expect(state).toMatchObject({ phase: "done", endReason: "fit" });
    expect(state.rounds).toHaveLength(2);
    expect(afterScore).toHaveBeenCalledTimes(2);
    expect(calls[1].messages.at(-1)?.content).toContain("Pāda 1 does not fit");
    expect(calls[0].schema).toMatchObject({ required: ["padas", "gloss"] });
  });

  it("recovers from one bad JSON reply", async () => {
    const { provider, calls } = scripted([
      "{oops",
      { padas: GOOD, gloss: "g" },
    ]);
    const state = await runLoop({ provider, config: CONFIG });
    expect(state).toMatchObject({ phase: "done", endReason: "fit" });
    expect(calls[1].messages.at(-1)?.content).toBe(
      "Return only JSON matching the schema.",
    );
  });

  it("stops after two bad JSON replies in a row", async () => {
    const { provider } = scripted([{ padas: ["one"], gloss: "" }]);
    const state = await runLoop({ provider, config: CONFIG });
    expect(state).toMatchObject({
      phase: "error",
      error: { kind: "bad_json" },
    });
  });

  it("times out a model that never answers", async () => {
    const { provider } = scripted(["hang"]);
    const state = await runLoop({ provider, config: CONFIG, timeoutMs: 20 });
    expect(state).toMatchObject({ phase: "error", error: { kind: "timeout" } });
  });

  it("reports a rate limit as such", async () => {
    const { provider } = scripted([new ProviderError("rate_limited", "429")]);
    const state = await runLoop({ provider, config: CONFIG });
    expect(state.error?.kind).toBe("rate_limited");
  });

  it("cancels cleanly and keeps the rounds so far", async () => {
    const controller = new AbortController();
    const { provider } = scripted([{ padas: MISFIT, gloss: "g" }, "hang"]);
    const run = runLoop({
      provider,
      config: CONFIG,
      signal: controller.signal,
      afterScore: async () => {
        setTimeout(() => controller.abort(), 5);
      },
    });
    const state = await run;
    expect(state.phase).toBe("idle");
    expect(state.rounds).toHaveLength(1);
  });
});
