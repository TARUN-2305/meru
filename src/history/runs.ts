// Saved live runs: what Compose keeps after each live run, and the History page lists. Pure: no React, no storage.
import type { LoopState } from "../agent/loop";
import type { TraceTurn } from "../agent/trace";
import { buildTrace, type Trace } from "../agent/trace";
import { metreById } from "../data";

export type Side = "alone" | "pingala";
export type Choice = Side | "duel";

export const SAVED_RUN_VERSION = 1;

export interface SavedSide {
  /** The final loop state, shown as it ended when the run is opened. */
  state: LoopState;
  /** The same run as a replayable trace (the format of public/traces/). */
  trace: Trace;
}

export interface SavedRun {
  version: typeof SAVED_RUN_VERSION;
  id: string;
  savedAt: string;
  choice: Choice;
  metre: string;
  topic: string;
  maxRounds: number;
  model: { id: string; label: string };
  sides: Partial<Record<Side, SavedSide>>;
}

export const SIDE_NAME: Readonly<Record<Side, string>> = {
  alone: "LLM alone",
  pingala: "LLM + Piṅgala",
};

/** A finished live run as a saved run, or null when there is nothing worth keeping (no round and no error). */
export function savedRunOf(run: {
  id: string;
  savedAt: Date;
  choice: Choice;
  model: { id: string; label: string };
  sides: Partial<Record<Side, { state: LoopState; turns: TraceTurn[] }>>;
}): SavedRun | null {
  const sides: Partial<Record<Side, SavedSide>> = {};
  let first: LoopState | undefined;
  for (const side of ["alone", "pingala"] as Side[]) {
    const ran = run.sides[side];
    if (!ran?.state.config) continue;
    if (ran.state.rounds.length === 0 && !ran.state.error) continue;
    first ??= ran.state;
    sides[side] = {
      state: ran.state,
      trace: buildTrace({
        id: `${run.id}-${side}`,
        recordedAt: run.savedAt,
        provider: "proxy",
        model: run.model.id,
        label: run.model.label,
        state: ran.state,
        turns: ran.turns,
      }),
    };
  }
  const config = first?.config;
  if (!config) return null;
  return {
    version: SAVED_RUN_VERSION,
    id: run.id,
    savedAt: run.savedAt.toISOString(),
    choice: run.choice,
    metre: config.metre.id,
    topic: config.topic,
    maxRounds: config.maxRounds,
    model: run.model,
    sides,
  };
}

/** How one side ended, in a few words. */
export function sideResult(state: LoopState): string {
  const n = state.rounds.length;
  const rounds = n === 1 ? "1 round" : `${n} rounds`;
  const best = state.rounds[state.best ?? n - 1];
  const fit = best ? `${best.fitSyllables} of ${best.totalSyllables}` : "";
  if (state.phase === "error") {
    return n === 0 ? "Failed before a draft" : `Failed after ${rounds}`;
  }
  if (state.phase !== "done") return `Stopped after ${rounds}`;
  switch (state.endReason) {
    case "fit":
      return `Fits after ${rounds}`;
    case "alone":
      return `One draft: ${fit} syllables fit`;
    default:
      return `Best ${fit} syllables in ${rounds}`;
  }
}

export function runResult(run: SavedRun): string {
  const sides = (["alone", "pingala"] as Side[]).filter((s) => run.sides[s]);
  if (sides.length === 1) return sideResult(run.sides[sides[0]]!.state);
  return sides
    .map((s) => `${SIDE_NAME[s]}: ${sideResult(run.sides[s]!.state)}`)
    .join(" · ");
}

export function runModeLabel(run: SavedRun): string {
  return run.choice === "duel" ? "Side by side" : SIDE_NAME[run.choice];
}

export function runMetreName(run: SavedRun): string {
  try {
    return metreById(run.metre).name;
  } catch {
    return run.metre;
  }
}

export interface DayGroup {
  label: string;
  runs: SavedRun[];
}

/** Newest first, grouped the way chat apps group conversations: Today, Yesterday, Previous 7 days, then by month. */
export function groupByDay(
  runs: readonly SavedRun[],
  now: Date = new Date(),
): DayGroup[] {
  const startOfDay = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOfDay(now);
  const DAY = 86_400_000;
  const groups: DayGroup[] = [];
  const sorted = [...runs].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  for (const run of sorted) {
    const at = new Date(run.savedAt);
    const days = Math.round((today - startOfDay(at)) / DAY);
    const label =
      days <= 0
        ? "Today"
        : days === 1
          ? "Yesterday"
          : days <= 7
            ? "Previous 7 days"
            : at.toLocaleDateString("en-GB", {
                month: "long",
                year: "numeric",
              });
    const last = groups.at(-1);
    if (last?.label === label) last.runs.push(run);
    else groups.push({ label, runs: [run] });
  }
  return groups;
}

/** Reads a downloaded run file: one saved run or a list of them. Throws with a plain message when it isn't one. */
export function parseSavedRuns(json: unknown): SavedRun[] {
  const list = Array.isArray(json) ? json : [json];
  if (list.length === 0) throw new Error("The file has no runs in it.");
  return list.map((item) => {
    if (!isSavedRun(item)) {
      throw new Error("This isn't a Meru run file.");
    }
    return item;
  });
}

function isSavedRun(value: unknown): value is SavedRun {
  if (typeof value !== "object" || value === null) return false;
  const run = value as Partial<SavedRun>;
  if (run.version !== SAVED_RUN_VERSION) return false;
  if (typeof run.id !== "string" || typeof run.savedAt !== "string")
    return false;
  if (Number.isNaN(Date.parse(run.savedAt))) return false;
  if (!["alone", "pingala", "duel"].includes(run.choice as string))
    return false;
  if (typeof run.metre !== "string" || typeof run.topic !== "string")
    return false;
  if (typeof run.model?.id !== "string" || typeof run.model.label !== "string")
    return false;
  const sides = Object.entries(run.sides ?? {});
  if (sides.length === 0) return false;
  return sides.every(
    ([side, saved]) =>
      (side === "alone" || side === "pingala") &&
      Array.isArray(saved?.state?.rounds) &&
      Array.isArray(saved?.trace?.turns),
  );
}

/** A file name for a downloaded run. */
export function runFileName(run: SavedRun): string {
  return `meru-run-${run.metre}-${run.savedAt.slice(0, 10)}-${run.id.slice(0, 8)}.json`;
}

/** "8 Dec 2026, 14:05" in the viewer's time zone. */
export function formatSavedAt(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
