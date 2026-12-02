// The agent loop as a pure reducer (HANDOFF §7.1). No React and no I/O, so the Compose screen and the bench
// harness drive the same logic.
//
//   idle → drafting → scanning → (all fit) → done
//                        └─ (misfit, round < max) → revising → scanning …
//                        └─ (round == max) → done (best so far shown)
//   any → error (timeout | rate_limited | bad_json | network); bad_json retries once first
import {
  fittingSyllables,
  requiredPattern,
  verseFeedback,
  type FeedbackLevel,
  type Metre,
  type VerseFeedback,
} from "../prosody";
import { BAD_JSON_NUDGE, draftMessage, reviseMessage } from "./prompts";
import type { ErrorKind, Message } from "./providers/types";

/**
 * alone: one draft, no feedback (study condition B0).
 * pingala: draft, then revise with Piṅgala's feedback (F1–F3, by feedback level).
 * resample: independent drafts, keep the best (B1).
 */
export type Mode = "alone" | "pingala" | "resample";

export interface LoopConfig {
  metre: Metre;
  topic: string;
  mode: Mode;
  /** 1–8 (HANDOFF §7.1 default 5). */
  maxRounds: number;
  /** How much the corrector says (RESEARCH §5). The UI always shows the full feedback. */
  level: FeedbackLevel;
}

export interface RoundResult {
  round: number;
  padas: string[];
  gloss: string;
  /** Full feedback for display. */
  feedback: VerseFeedback;
  /** Pādas that fit after this round. They are frozen from now on (pingala mode). */
  locked: boolean[];
  /** Pādas the model was asked to write or rewrite this round. */
  revised: boolean[];
  fitPadas: number;
  fitSyllables: number;
  totalSyllables: number;
  /** Total issues across pādas: the "1 fix" in "Round 2 of 5 · 1 fix". */
  fixes: number;
  usage?: { in: number; out: number };
  latencyMs?: number;
}

export type Phase =
  "idle" | "drafting" | "scanning" | "revising" | "done" | "error";

export type EndReason = "fit" | "alone" | "max_rounds";

export interface LoopState {
  phase: Phase;
  config: LoopConfig | null;
  rounds: RoundResult[];
  /** Index of the round with the most fitting syllables (latest wins ties). */
  best: number | null;
  endReason: EndReason | null;
  error: { kind: ErrorKind; message: string } | null;
  /** True after one bad JSON reply: the next request adds the nudge, and a second bad reply is an error. */
  badJsonRetry: boolean;
}

export type LoopEvent =
  | { type: "start"; config: LoopConfig }
  | {
      type: "response";
      padas: string[];
      gloss: string;
      usage?: { in: number; out: number };
      latencyMs?: number;
    }
  | { type: "scanned" }
  | { type: "error"; kind: ErrorKind; message: string }
  | { type: "cancel" }
  | { type: "reset" };

export const INITIAL_LOOP_STATE: LoopState = {
  phase: "idle",
  config: null,
  rounds: [],
  best: null,
  endReason: null,
  error: null,
  badJsonRetry: false,
};

export function loopReducer(state: LoopState, event: LoopEvent): LoopState {
  switch (event.type) {
    case "start":
      return {
        ...INITIAL_LOOP_STATE,
        config: {
          ...event.config,
          maxRounds: clampRounds(event.config.maxRounds),
        },
        phase: "drafting",
      };

    case "response": {
      if (
        !state.config ||
        (state.phase !== "drafting" && state.phase !== "revising")
      ) {
        return state;
      }
      const round = scoreRound(state, event);
      const rounds = [...state.rounds, round];
      return {
        ...state,
        phase: "scanning",
        rounds,
        best: bestIndex(rounds),
        badJsonRetry: false,
      };
    }

    case "scanned": {
      if (!state.config || state.phase !== "scanning") return state;
      const last = state.rounds.at(-1);
      if (!last) return state;
      if (last.feedback.fits)
        return { ...state, phase: "done", endReason: "fit" };
      if (state.config.mode === "alone")
        return { ...state, phase: "done", endReason: "alone" };
      if (state.rounds.length >= state.config.maxRounds) {
        return { ...state, phase: "done", endReason: "max_rounds" };
      }
      return {
        ...state,
        phase: state.config.mode === "pingala" ? "revising" : "drafting",
      };
    }

    case "error":
      if (event.kind === "bad_json" && !state.badJsonRetry) {
        return { ...state, badJsonRetry: true };
      }
      return {
        ...state,
        phase: "error",
        error: { kind: event.kind, message: event.message },
      };

    case "cancel":
      return state.phase === "done" || state.phase === "error"
        ? state
        : { ...state, phase: "idle" };

    case "reset":
      return INITIAL_LOOP_STATE;
  }
}

/** Messages for the next request, given the rounds so far. */
export function nextMessages(state: LoopState): Message[] {
  const config = state.config;
  if (!config) return [];
  const messages: Message[] = [
    { role: "user", content: draftMessage(config.metre, config.topic) },
  ];
  if (config.mode === "pingala") {
    // Only the latest round goes back: it already holds the locked pādas, and a fixed-size prompt keeps every round
    // cheap and inside free-tier token limits (PLAN §2). Full history would grow ~800 tokens a round.
    for (const round of state.rounds.slice(-1)) {
      messages.push(
        {
          role: "assistant",
          content: JSON.stringify({ padas: round.padas, gloss: round.gloss }),
        },
        {
          role: "user",
          content: reviseMessage(
            verseFeedback(config.metre, round.padas, config.level).text,
            round.locked.flatMap((locked, i) => (locked ? [i + 1] : [])),
          ),
        },
      );
    }
  }
  if (state.badJsonRetry)
    messages.push({ role: "user", content: BAD_JSON_NUDGE });
  return messages;
}

function scoreRound(
  state: LoopState,
  event: Extract<LoopEvent, { type: "response" }>,
): RoundResult {
  const config = state.config as LoopConfig;
  const previous = config.mode === "pingala" ? state.rounds.at(-1) : undefined;
  // Locked pādas are frozen: the client ignores any change the model makes to them.
  const padas = event.padas.map((pada, i) =>
    previous?.locked[i] ? previous.padas[i] : pada,
  );
  const revised = padas.map((_, i) => !previous?.locked[i]);
  const feedback = verseFeedback(config.metre, padas, "full");
  const fitSyllables = feedback.padas.reduce(
    (sum, p) => sum + fittingSyllables(p.required, p.found),
    0,
  );
  return {
    round: state.rounds.length + 1,
    padas,
    gloss: event.gloss,
    feedback,
    locked: feedback.padas.map((p) => p.fits),
    revised,
    fitPadas: feedback.padas.filter((p) => p.fits).length,
    fitSyllables,
    totalSyllables: [0, 1, 2, 3].reduce(
      (sum, i) => sum + requiredPattern(config.metre, i).length,
      0,
    ),
    fixes: feedback.padas.reduce((sum, p) => sum + p.issues.length, 0),
    usage: event.usage,
    latencyMs: event.latencyMs,
  };
}

function bestIndex(rounds: readonly RoundResult[]): number | null {
  let best: number | null = null;
  rounds.forEach((round, i) => {
    if (best === null || round.fitSyllables >= rounds[best].fitSyllables)
      best = i;
  });
  return best;
}

function clampRounds(value: number): number {
  return Math.min(8, Math.max(1, Math.round(value)));
}
