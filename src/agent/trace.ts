// Recorded agent runs (HANDOFF §7.6), replayed by the mock provider. Files live in public/traces/.
import type { FeedbackLevel } from "../prosody";
import type { EndReason, LoopState, Mode, Phase } from "./loop";
import type { ErrorKind, Message } from "./providers/types";

export interface TraceTurn {
  round: number;
  request?: { messages: Message[] };
  /** What the model returned (before locked pādas were frozen). */
  response?: unknown;
  /** A recorded failure for this call instead of a response. */
  error?: { kind: ErrorKind; message: string };
  latencyMs: number;
  usage?: { in: number; out: number };
}

export interface Trace {
  id: string;
  recordedAt: string;
  provider: string;
  model: string;
  /** Display name of the model, for real recordings. */
  label?: string;
  metre: string;
  mode: Mode;
  level?: FeedbackLevel;
  maxRounds?: number;
  topic: string;
  /** Synthetic traces were made by hand for UI work. The UI shows a "synthetic data" chip. */
  synthetic: boolean;
  note?: string;
  /** How the recorded run ended; a replay must end the same way. Synthetic traces converge (pingala) or stop (alone). */
  outcome?: {
    phase: Phase;
    endReason: EndReason | null;
    fitSyllables: number[];
  };
  turns: TraceTurn[];
}

export interface TraceIndexEntry {
  id: string;
  file: string;
  metre: string;
  mode: Mode;
  topic: string;
  model: string;
  label?: string;
  synthetic: boolean;
}

/** A real run as a trace, ready to replay with the mock provider. */
export function buildTrace(run: {
  id: string;
  recordedAt: Date;
  provider: string;
  model: string;
  label: string;
  state: LoopState;
  turns: TraceTurn[];
}): Trace {
  const { state } = run;
  const config = state.config;
  if (!config) throw new Error("buildTrace: the run never started.");
  const date = run.recordedAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return {
    id: run.id,
    recordedAt: run.recordedAt.toISOString(),
    provider: run.provider,
    model: run.model,
    label: run.label,
    metre: config.metre.id,
    mode: config.mode,
    level: config.level,
    maxRounds: config.maxRounds,
    topic: config.topic,
    synthetic: false,
    note: `Recorded live on ${date} with ${run.label}. The verse is model output: Meru checks its metre only, not its Sanskrit.`,
    outcome: {
      phase: state.phase,
      endReason: state.endReason,
      fitSyllables: state.rounds.map((r) => r.fitSyllables),
    },
    turns: run.turns,
  };
}

const base = () =>
  (typeof import.meta !== "undefined" && import.meta.env?.BASE_URL) || "/";

export async function loadTraceIndex(): Promise<TraceIndexEntry[]> {
  const response = await fetch(`${base()}traces/index.json`);
  if (!response.ok) throw new Error(`Trace index: HTTP ${response.status}`);
  return (await response.json()) as TraceIndexEntry[];
}

export async function loadTrace(entry: TraceIndexEntry): Promise<Trace> {
  const response = await fetch(`${base()}traces/${entry.file}`);
  if (!response.ok)
    throw new Error(`Trace ${entry.id}: HTTP ${response.status}`);
  return (await response.json()) as Trace;
}
