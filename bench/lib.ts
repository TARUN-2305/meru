// Pure parts of the experiment harness (RESEARCH §5): the run grid, run records, pacing, RQ1 scoring and the summary
// statistics. No I/O here, so all of it is unit-tested; run.ts, scansion.ts and summary.ts do the I/O.
import type { EndReason, LoopState, Mode, Phase } from "../src/agent/loop";
import type { FeedbackLevel, Syllable, Weight } from "../src/prosody";
import {
  LONG_VOWELS,
  normalizeIast,
  syllabify,
  tokenize,
} from "../src/prosody";

// ---------- Conditions and the grid ----------

export type ConditionId = "B0" | "B1" | "F1" | "F2" | "F3";

export interface Condition {
  id: ConditionId;
  mode: Mode;
  level: FeedbackLevel;
  maxRounds: number;
}

export const K = 5;

export const CONDITIONS: Readonly<Record<ConditionId, Condition>> = {
  B0: { id: "B0", mode: "alone", level: "full", maxRounds: 1 },
  B1: { id: "B1", mode: "resample", level: "full", maxRounds: K },
  F1: { id: "F1", mode: "pingala", level: "binary", maxRounds: K },
  F2: { id: "F2", mode: "pingala", level: "pattern", maxRounds: K },
  F3: { id: "F3", mode: "pingala", level: "full", maxRounds: K },
};

export const PILOT_METRES = ["anustubh", "mandakranta"];
export const FULL_METRES = [
  "anustubh",
  "indravajra",
  "vasantatilaka",
  "mandakranta",
  "sardulavikridita",
  "sragdhara",
];

export interface RunSpec {
  runId: string;
  model: string;
  metre: string;
  topic: string;
  topicIndex: number;
  condition: ConditionId;
}

export interface GridOptions {
  models: readonly string[];
  metres: readonly string[];
  topics: readonly string[];
  conditions?: readonly ConditionId[];
}

/** Every run in the grid, ordered so that each model's runs interleave metres, topics and conditions. */
export function buildGrid(options: GridOptions): RunSpec[] {
  const conditions =
    options.conditions ?? (Object.keys(CONDITIONS) as ConditionId[]);
  const runs: RunSpec[] = [];
  options.topics.forEach((topic, topicIndex) => {
    for (const metre of options.metres) {
      for (const condition of conditions) {
        for (const model of options.models) {
          runs.push({
            runId: runIdOf(model, metre, topicIndex, condition),
            model,
            metre,
            topic,
            topicIndex,
            condition,
          });
        }
      }
    }
  });
  return runs;
}

export function runIdOf(
  model: string,
  metre: string,
  topicIndex: number,
  condition: ConditionId,
): string {
  return `${model}|${metre}|t${topicIndex}|${condition}`;
}

// ---------- Run records (one JSONL line each) ----------

export interface RoundRecord {
  round: number;
  padas: string[];
  gloss: string;
  fitPadas: number;
  fitSyllables: number;
  totalSyllables: number;
  usage?: { in: number; out: number };
  latencyMs?: number;
}

export interface RunRecord extends RunSpec {
  /** Exact provider model ID and date: providers retire models. */
  providerModel: string;
  provider: string;
  startedAt: string;
  finishedAt: string;
  phase: Phase;
  endReason: EndReason | null;
  error: { kind: string; message: string } | null;
  calls: number;
  /** Infrastructure retries (rate limits, overload, network): not model calls. */
  retries: number;
  tokensIn: number;
  tokensOut: number;
  fullFit: boolean;
  /** 1-based round of the first full fit, or null. */
  firstFitRound: number | null;
  /** Best round's syllable fit, as a fraction. */
  bestFit: number;
  rounds: RoundRecord[];
}

export function recordOf(
  spec: RunSpec,
  state: LoopState,
  meta: {
    provider: string;
    providerModel: string;
    startedAt: string;
    finishedAt: string;
    calls: number;
    retries: number;
  },
): RunRecord {
  const rounds: RoundRecord[] = state.rounds.map((r) => ({
    round: r.round,
    padas: r.padas,
    gloss: r.gloss,
    fitPadas: r.fitPadas,
    fitSyllables: r.fitSyllables,
    totalSyllables: r.totalSyllables,
    usage: r.usage,
    latencyMs: r.latencyMs,
  }));
  const first = rounds.find((r) => r.fitPadas === 4);
  const best = rounds.reduce(
    (m, r) => Math.max(m, r.fitSyllables / r.totalSyllables),
    0,
  );
  return {
    ...spec,
    ...meta,
    phase: state.phase,
    endReason: state.endReason,
    error: state.error,
    tokensIn: rounds.reduce((n, r) => n + (r.usage?.in ?? 0), 0),
    tokensOut: rounds.reduce((n, r) => n + (r.usage?.out ?? 0), 0),
    fullFit: first !== undefined,
    firstFitRound: first?.round ?? null,
    bestFit: best,
    rounds,
  };
}

/** Run ids already recorded, from the JSONL text. Malformed lines (an interrupted write) are skipped. */
export function doneRunIds(jsonl: string): Set<string> {
  const done = new Set<string>();
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    try {
      const record = JSON.parse(line) as { runId?: string };
      if (record.runId) done.add(record.runId);
    } catch {
      // skip a partial line
    }
  }
  return done;
}

export function parseRecords<T>(jsonl: string): T[] {
  const out: T[] = [];
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    try {
      out.push(JSON.parse(line) as T);
    } catch {
      // skip a partial line
    }
  }
  return out;
}

// ---------- Pacing ----------

/** Spaces calls at least 60 000 / rpm ms apart. `wait` resolves when the next call may start. */
export class RateGate {
  private readonly gapMs: number;
  private next = 0;

  constructor(rpm: number) {
    this.gapMs = Math.ceil(60_000 / rpm);
  }

  /** Reserves the next slot; returns how long to wait from `now`. */
  reserve(now: number): number {
    const start = Math.max(now, this.next);
    this.next = start + this.gapMs;
    return start - now;
  }

  /** Pushes the next slot back, after a rate-limit reply. */
  pause(now: number, ms: number) {
    this.next = Math.max(this.next, now + ms);
  }
}

/** Backoff before retry n (0-based) of an infrastructure failure: 20 s, 60 s, 180 s. */
export function backoffMs(attempt: number): number {
  return 20_000 * 3 ** attempt;
}

// ---------- RQ1: scansion ----------

export type WeightRule =
  | "long vowel"
  | "e, o, ai, au"
  | "anusvāra or visarga"
  | "conjunct within a word"
  | "conjunct across words"
  | "aspirate counts as one"
  | "short and open";

const DIPHTHONGS = new Set(["e", "o", "ai", "au"]);

/** The rule that sets each syllable's natural weight, for sorting a model's scansion errors (RESEARCH §3.5). */
export function weightRules(
  pada: string,
): { syllable: Syllable; rule: WeightRule }[] {
  const syllables = syllabify(pada);
  const input = normalizeIast(pada);
  const tokens = tokenize(pada);
  const vowels = tokens.filter((t) => t.kind === "V");
  return syllables.map((syllable, i) => {
    const vowel = vowels[i];
    const nextVowel = vowels[i + 1];
    const end = nextVowel ? nextVowel.index : input.length;
    const after = tokens.filter((t) => t.index > vowel.index && t.index < end);
    const consonants = after.filter((t) => t.kind === "C");
    let rule: WeightRule;
    if (DIPHTHONGS.has(vowel.text)) rule = "e, o, ai, au";
    else if (LONG_VOWELS.has(vowel.text)) rule = "long vowel";
    else if (after.some((t) => t.kind === "M")) rule = "anusvāra or visarga";
    else if (consonants.length >= 2 && nextVowel) {
      const gap = input.slice(
        vowel.index + vowel.text.length,
        consonants[consonants.length - 1].index,
      );
      rule = /[^\p{L}\p{M}]/u.test(gap)
        ? "conjunct across words"
        : "conjunct within a word";
    } else if (
      consonants.length === 1 &&
      consonants[0].text.length === 2 &&
      consonants[0].text.endsWith("h")
    ) {
      rule = "aspirate counts as one";
    } else rule = "short and open";
    return { syllable, rule };
  });
}

export interface ScansionScore {
  syllables: number;
  correct: number;
  lengthOk: boolean;
  errors: { rule: WeightRule; expected: Weight; got: string }[];
}

/** Compares a model's L/G string for one pāda with the checker's natural weights, position by position. */
export function scoreScansion(pada: string, answer: unknown): ScansionScore {
  const rules = weightRules(pada);
  const got =
    typeof answer === "string"
      ? answer.toUpperCase().replace(/[^LG]/g, "")
      : "";
  const errors: ScansionScore["errors"] = [];
  let correct = 0;
  rules.forEach(({ syllable, rule }, i) => {
    const g = got[i] ?? "";
    if (g === syllable.naturalWeight) correct++;
    else
      errors.push({
        rule,
        expected: syllable.naturalWeight,
        got: g || "missing",
      });
  });
  return {
    syllables: rules.length,
    correct,
    lengthOk: got.length === rules.length,
    errors,
  };
}

// ---------- Summary statistics ----------

/** Wilson 95% interval for a proportion. */
export function wilson(successes: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96;
  const p = successes / n;
  const denom = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / denom;
  const half =
    (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

export interface Row {
  key: string;
  n: number;
  fullFit: number;
  ci: [number, number];
  meanBestFit: number;
  meanCalls: number;
  meanRoundsToFit: number | null;
  meanTokens: number;
  errors: number;
}

/** Groups finished runs by a key and summarises each group. Runs that ended in an infrastructure error count as n. */
export function summarise(
  records: readonly RunRecord[],
  keyOf: (r: RunRecord) => string,
): Row[] {
  const groups = new Map<string, RunRecord[]>();
  for (const r of records) {
    const key = keyOf(r);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, rs]) => {
      const fits = rs.filter((r) => r.fullFit);
      const mean = (xs: number[]) =>
        xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
      return {
        key,
        n: rs.length,
        fullFit: fits.length / rs.length,
        ci: wilson(fits.length, rs.length),
        meanBestFit: mean(rs.map((r) => r.bestFit)),
        meanCalls: mean(rs.map((r) => r.calls)),
        meanRoundsToFit: fits.length
          ? mean(fits.map((r) => r.firstFitRound ?? 0))
          : null,
        meanTokens: mean(rs.map((r) => r.tokensIn + r.tokensOut)),
        errors: rs.filter((r) => r.phase === "error").length,
      };
    });
}

const pct = (x: number) => `${(100 * x).toFixed(0)}%`;

export function formatRows(title: string, rows: readonly Row[]): string {
  const header = [
    "",
    "n",
    "full fit",
    "95% CI",
    "best syll. fit",
    "calls",
    "rounds to fit",
    "tokens",
    "errors",
  ];
  const body = rows.map((r) => [
    r.key,
    String(r.n),
    pct(r.fullFit),
    `${pct(r.ci[0])}–${pct(r.ci[1])}`,
    pct(r.meanBestFit),
    r.meanCalls.toFixed(1),
    r.meanRoundsToFit === null ? "—" : r.meanRoundsToFit.toFixed(1),
    Math.round(r.meanTokens).toLocaleString("en-IN"),
    String(r.errors),
  ]);
  return table(title, header, body);
}

export function table(
  title: string,
  header: string[],
  body: string[][],
): string {
  const widths = header.map((h, i) =>
    Math.max(h.length, ...body.map((row) => row[i].length)),
  );
  const line = (cells: string[]) =>
    cells
      .map((c, i) => (i === 0 ? c.padEnd(widths[i]) : c.padStart(widths[i])))
      .join("  ");
  return [
    title,
    line(header),
    widths.map((w) => "-".repeat(w)).join("  "),
    ...body.map(line),
  ].join("\n");
}
