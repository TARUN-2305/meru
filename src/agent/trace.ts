// Recorded agent runs (HANDOFF §7.6), replayed by the mock provider. Files live in public/traces/.
import type { FeedbackLevel } from "../prosody";
import type { EndReason, Mode, Phase } from "./loop";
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
