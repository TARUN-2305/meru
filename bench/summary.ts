// Prints the summary tables from bench/results: repair runs by model × condition, by metre × condition, and the RQ1
// scansion accuracy with errors by weight rule. Pilot numbers are for checking the harness, not for the paper.
//
//   npm run bench:summary
import { readFile } from "node:fs/promises";
import {
  formatRows,
  parseRecords,
  summarise,
  table,
  wilson,
  type RunRecord,
  type WeightRule,
} from "./lib";

const RESULTS = new URL("./results/", import.meta.url);
const runs = parseRecords<RunRecord>(
  await readFile(new URL("runs.jsonl", RESULTS), "utf8").catch(() => ""),
);
const failures = parseRecords<{ runId: string }>(
  await readFile(new URL("failures.jsonl", RESULTS), "utf8").catch(() => ""),
);

console.log(
  `${runs.length} runs recorded; ${failures.length} provider failures logged (retried on resume).\n`,
);
if (runs.length > 0) {
  console.log(
    formatRows(
      "Repair by condition",
      summarise(runs, (r) => r.condition),
    ),
  );
  console.log();
  console.log(
    formatRows(
      "Repair by model × condition",
      summarise(runs, (r) => `${r.model} ${r.condition}`),
    ),
  );
  console.log();
  console.log(
    formatRows(
      "Repair by metre × condition",
      summarise(runs, (r) => `${r.metre} ${r.condition}`),
    ),
  );
  console.log();
}

interface ScansionRecord {
  model: string;
  syllables: number;
  correct: number;
  error: string | null;
  padas: { lengthOk: boolean; errors: { rule: WeightRule }[] }[];
}
const scans = parseRecords<ScansionRecord>(
  await readFile(new URL("scansion.jsonl", RESULTS), "utf8").catch(() => ""),
);
if (scans.length > 0) {
  const models = [...new Set(scans.map((s) => s.model))].sort();
  const rules = [
    ...new Set(
      scans.flatMap((s) => s.padas.flatMap((p) => p.errors.map((e) => e.rule))),
    ),
  ].sort();
  const pct = (x: number) => `${(100 * x).toFixed(0)}%`;
  const body = models.map((model) => {
    const rs = scans.filter((s) => s.model === model);
    const syllables = rs.reduce((n, s) => n + s.syllables, 0);
    const correct = rs.reduce((n, s) => n + s.correct, 0);
    const [lo, hi] = wilson(correct, syllables);
    const padas = rs.flatMap((s) => s.padas);
    const errors = padas.flatMap((p) => p.errors);
    return [
      model,
      String(rs.length),
      pct(correct / syllables),
      `${pct(lo)}–${pct(hi)}`,
      pct(padas.filter((p) => p.lengthOk).length / padas.length),
      ...rules.map((rule) =>
        String(errors.filter((e) => e.rule === rule).length),
      ),
    ];
  });
  console.log(
    table(
      "RQ1 scansion: syllable accuracy and errors by rule",
      ["", "verses", "accuracy", "95% CI", "right length", ...rules],
      body,
    ),
  );
}
