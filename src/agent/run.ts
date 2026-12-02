// Drives the loop reducer against a provider. Works in the browser (Compose) and in Node (bench).
import {
  INITIAL_LOOP_STATE,
  loopReducer,
  nextMessages,
  type LoopConfig,
  type LoopEvent,
  type LoopState,
  type RoundResult,
} from "./loop";
import { SYSTEM_PROMPT } from "./prompts";
import {
  ProviderError,
  type GenerateResult,
  type LLMProvider,
} from "./providers/types";
import { VERSE_SCHEMA, parseVerse } from "./schema";

export const DEFAULT_TIMEOUT_MS = 20_000;

export interface RunOptions {
  provider: LLMProvider;
  config: LoopConfig;
  timeoutMs?: number;
  /** Aborting cancels the run; the rounds so far are kept. */
  signal?: AbortSignal;
  onState?: (state: LoopState) => void;
  /** Awaited after each draft is scored, before the loop decides; the UI plays its scan sweep here. */
  afterScore?: (round: RoundResult, state: LoopState) => Promise<void>;
}

export async function runLoop(options: RunOptions): Promise<LoopState> {
  const { provider, config, signal, onState, afterScore } = options;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let state = INITIAL_LOOP_STATE;
  const dispatch = (event: LoopEvent) => {
    state = loopReducer(state, event);
    onState?.(state);
  };

  dispatch({ type: "start", config });
  while (state.phase === "drafting" || state.phase === "revising") {
    if (signal?.aborted) {
      dispatch({ type: "cancel" });
      break;
    }
    const started = Date.now();
    let result: GenerateResult;
    try {
      result = await callWithTimeout(
        provider,
        {
          system: SYSTEM_PROMPT,
          messages: nextMessages(state),
          schema: VERSE_SCHEMA,
        },
        timeoutMs,
        signal,
      );
    } catch (error) {
      if (signal?.aborted) {
        dispatch({ type: "cancel" });
        break;
      }
      if (error instanceof ProviderError) {
        dispatch({ type: "error", kind: error.kind, message: error.message });
      } else {
        dispatch({
          type: "error",
          kind: "network",
          message: error instanceof Error ? error.message : String(error),
        });
      }
      continue; // a bad_json retry keeps the phase; any other error ends the loop
    }

    const parsed = parseVerse(result.json);
    if (!parsed.ok) {
      dispatch({ type: "error", kind: "bad_json", message: parsed.message });
      continue;
    }
    dispatch({
      type: "response",
      ...parsed.value,
      usage: result.usage,
      latencyMs: Date.now() - started,
    });
    const round = state.rounds.at(-1);
    if (round && afterScore) await afterScore(round, state);
    if (signal?.aborted) {
      dispatch({ type: "cancel" });
      break;
    }
    dispatch({ type: "scanned" });
  }
  return state;
}

async function callWithTimeout(
  provider: LLMProvider,
  request: {
    system: string;
    messages: ReturnType<typeof nextMessages>;
    schema: object;
  },
  timeoutMs: number,
  outer?: AbortSignal,
): Promise<GenerateResult> {
  const controller = new AbortController();
  const forward = () => controller.abort(outer?.reason);
  outer?.addEventListener("abort", forward, { once: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      // Reject first: aborting makes the provider reject too, and the race must report the timeout.
      reject(
        new ProviderError(
          "timeout",
          `The model didn't reply within ${Math.round(timeoutMs / 1000)} s.`,
        ),
      );
      controller.abort();
    }, timeoutMs);
  });
  try {
    return await Promise.race([
      provider.generate({ ...request, signal: controller.signal }),
      timeout,
    ]);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", forward);
  }
}

/** Plain-language error text for the UI (HANDOFF §5.6). */
export function errorText(
  kind: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): string {
  switch (kind) {
    case "timeout":
      return `The model didn't reply within ${Math.round(timeoutMs / 1000)} s. Try again, or replay a recorded run.`;
    case "rate_limited":
      return "The model is rate-limited right now. Wait a minute and try again, or replay a recorded run.";
    case "bad_json":
      return "The model's reply wasn't in the verse format, twice in a row. Try again.";
    case "upstream":
      return "The model service refused the request. Try another model, or replay a recorded run.";
    default:
      return "Couldn't reach the model. Check the connection and try again, or replay a recorded run.";
  }
}
