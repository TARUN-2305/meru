// The provider bench/ uses: the Worker's adapter called directly, paced per model, with infrastructure failures
// (rate limits, overload, network, slow replies) retried with backoff so they never count as model behaviour.
import { ProviderError, type LLMProvider } from "../src/agent/providers/types";
import { callModel, type ModelEntry } from "../worker/src/adapter";
import { RateGate, backoffMs } from "./lib";

export const ATTEMPT_TIMEOUT_MS = 60_000;
export const MAX_RETRIES = 3;

export interface Counters {
  calls: number;
  retries: number;
}

/** Raised when a provider says it is out of credit: the whole model stops, not just the run. */
export class StopModel extends Error {}

export function benchProvider(
  entry: ModelEntry,
  key: string,
  gate: RateGate,
  counters: Counters,
  temperature: number,
): LLMProvider {
  const model: ModelEntry = {
    ...entry,
    extra: { ...entry.extra, temperature },
  };
  return {
    id: "proxy",
    label: entry.label,
    async generate({ system, messages, schema }) {
      for (let attempt = 0; ; attempt++) {
        await sleep(gate.reserve(Date.now()));
        try {
          const result = await callModel(
            model,
            key,
            { system, messages, schema },
            { signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS) },
          );
          counters.calls++;
          return { json: result.json, usage: result.usage };
        } catch (error) {
          const kind = error instanceof ProviderError ? error.kind : "network";
          const message =
            error instanceof Error ? error.message : String(error);
          if (/out of credit/.test(message)) throw new StopModel(message);
          // bad_json is the model's own behaviour: let the loop handle it (one retry, then an error).
          if (kind === "bad_json") {
            counters.calls++;
            throw error;
          }
          // Only transient failures are retried: a bad key, a missing model or a bad request will not fix itself.
          const transient =
            kind === "rate_limited" ||
            kind === "timeout" ||
            kind === "network" ||
            /overloaded|HTTP 5\d\d|no JSON/.test(message);
          if (!transient || attempt >= MAX_RETRIES) throw error;
          counters.retries++;
          const wait = backoffMs(attempt);
          gate.pause(Date.now(), wait);
          console.log(
            `  ${entry.id}: ${kind} (${message}); retrying in ${wait / 1000} s`,
          );
        }
      }
    },
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
