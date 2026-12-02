// The mock provider (HANDOFF §7.4): replays a recorded trace turn by turn with its recorded delays. The default in
// development and the fallback in demos.
import type { Trace } from "../trace";
import { ProviderError, type LLMProvider } from "./types";

export interface MockOptions {
  /** Multiplies recorded latencies: 1 = as recorded, 0 = instant (tests). */
  speed?: number;
}

export function mockProvider(
  trace: Trace,
  options: MockOptions = {},
): LLMProvider {
  const speed = options.speed ?? 1;
  let call = 0;
  return {
    id: "mock",
    label: trace.synthetic
      ? "Recorded run (synthetic)"
      : `Recorded run · ${trace.model}`,
    async generate({ signal }) {
      const turn = trace.turns[Math.min(call, trace.turns.length - 1)];
      call += 1;
      if (!turn)
        throw new ProviderError("network", "The recorded run has no turns.");
      await sleep(turn.latencyMs * speed, signal);
      if (turn.error)
        throw new ProviderError(turn.error.kind, turn.error.message);
      return { json: turn.response, usage: turn.usage };
    },
  };
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}
