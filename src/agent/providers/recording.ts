// Wraps a provider and records every call as a trace turn, failures included, in the order the loop sees them.
// Used by Compose (saved runs) and scripts/record-trace.ts (public/traces).
import type { TraceTurn } from "../trace";
import { ProviderError, type LLMProvider } from "./types";

export function recordingProvider(
  inner: LLMProvider,
  turns: TraceTurn[],
  /** The round this call belongs to: the number of scored rounds plus one. */
  roundOf: () => number,
): LLMProvider {
  return {
    id: inner.id,
    label: inner.label,
    async generate(request) {
      const started = Date.now();
      const round = roundOf();
      const sent = { messages: request.messages.map((m) => ({ ...m })) };
      try {
        const result = await inner.generate(request);
        turns.push({
          round,
          request: sent,
          response: result.json,
          latencyMs: Date.now() - started,
          usage: result.usage,
        });
        return result;
      } catch (error) {
        // An abort without a provider error means the loop's timeout fired (or the run was stopped).
        const known = error instanceof ProviderError;
        turns.push({
          round,
          request: sent,
          error: {
            kind: known ? error.kind : "timeout",
            message: known ? error.message : "The model didn't reply in time.",
          },
          latencyMs: Date.now() - started,
        });
        throw error;
      }
    },
  };
}
