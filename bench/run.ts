// Experiment runner (RESEARCH §5). Runs the grid of topic × metre × model × condition through the same agent loop as
// the app, and appends one JSON line per finished run to bench/results/runs.jsonl. Rerunning skips finished runs, so
// an interrupted run is never paid for twice.
//
//   npm run bench -- --pilot                  2 metres × 5 topics × 5 models × 5 conditions = 250 runs
//   npm run bench -- --full                   6 metres × 10 topics × 5 models × 5 conditions = 1,500 runs
//   npm run bench -- --pilot --models gemini-flash-lite,sarvam-105b --dry
//
// Each model runs in its own lane, one run at a time, paced by bench/models.json. Keys come from .env.
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { runLoop } from "../src/agent/run";
import { metreById } from "../src/data";
import { PROVIDERS, findModel, type ModelEntry } from "../worker/src/adapter";
import {
  CONDITIONS,
  FULL_METRES,
  PILOT_METRES,
  RateGate,
  buildGrid,
  doneRunIds,
  recordOf,
  type RunSpec,
} from "./lib";
import { StopModel, benchProvider, type Counters } from "./provider";
import benchModels from "./models.json";
import TOPICS from "./topics.json";

const RESULTS = new URL("./results/", import.meta.url);
const RUNS = new URL("runs.jsonl", RESULTS);
const FAILURES = new URL("failures.jsonl", RESULTS);
const MAX_FAILURES_IN_A_ROW = 3;

const { values } = parseArgs({
  options: {
    pilot: { type: "boolean", default: false },
    full: { type: "boolean", default: false },
    models: { type: "string" },
    dry: { type: "boolean", default: false },
    limit: { type: "string" },
  },
});

if (values.pilot === values.full)
  fail("Pass exactly one of --pilot or --full.");
const wanted = values.models?.split(",") ?? benchModels.models.map((m) => m.id);
const lanes = benchModels.models.filter((m) => wanted.includes(m.id));
const grid = buildGrid({
  models: lanes.map((m) => m.id),
  metres: values.pilot ? PILOT_METRES : FULL_METRES,
  topics: values.pilot ? TOPICS.slice(0, 5) : TOPICS,
});

await mkdir(RESULTS, { recursive: true });
const done = doneRunIds(await readFile(RUNS, "utf8").catch(() => ""));
const todo = grid.filter((r) => !done.has(r.runId));
console.log(
  `${grid.length} runs in the grid, ${done.size} already recorded, ${todo.length} to go.`,
);
if (values.dry) process.exit(0);

let finished = 0;
await Promise.all(
  lanes.map(async ({ id, rpm }) => {
    const entry = findModel(id);
    if (!entry)
      return console.log(`${id}: not in worker/models.json, skipped.`);
    const key = process.env[PROVIDERS[entry.provider].secret];
    if (!key)
      return console.log(
        `${id}: ${PROVIDERS[entry.provider].secret} not set, skipped.`,
      );
    const gate = new RateGate(rpm);
    let runs = todo.filter((r) => r.model === id);
    if (values.limit) runs = runs.slice(0, Number(values.limit));
    let failuresInARow = 0;
    for (const spec of runs) {
      let recorded: boolean;
      try {
        recorded = await runOne(spec, entry, key, gate);
      } catch (error) {
        if (error instanceof StopModel) {
          console.log(`${id}: stopped (${error.message}).`);
          return;
        }
        throw error;
      }
      if (recorded) {
        finished++;
        failuresInARow = 0;
      } else if (++failuresInARow >= MAX_FAILURES_IN_A_ROW) {
        console.log(
          `${id}: ${MAX_FAILURES_IN_A_ROW} runs in a row failed on the provider's side; lane stopped. Resume later.`,
        );
        return;
      }
    }
  }),
);
console.log(
  `Done: ${finished} runs recorded this session. Summarise with \`npm run bench:summary\`.`,
);

/** Runs one spec. Returns false when the provider failed (rate limit, overload, network): such runs are logged to
 * failures.jsonl but not recorded, so the next resume tries them again. A bad-JSON ending is the model's own
 * behaviour and is recorded. */
async function runOne(
  spec: RunSpec,
  entry: ModelEntry,
  key: string,
  gate: RateGate,
): Promise<boolean> {
  const condition = CONDITIONS[spec.condition];
  const counters: Counters = { calls: 0, retries: 0 };
  const startedAt = new Date().toISOString();
  let stop: unknown = null;
  const provider = benchProvider(
    entry,
    key,
    gate,
    counters,
    benchModels.temperature,
  );
  const state = await runLoop({
    provider: {
      ...provider,
      generate: async (request) => {
        try {
          return await provider.generate(request);
        } catch (error) {
          if (error instanceof StopModel) stop = error;
          throw error;
        }
      },
    },
    config: {
      metre: metreById(spec.metre),
      topic: spec.topic,
      mode: condition.mode,
      maxRounds: condition.maxRounds,
      level: condition.level,
    },
    // Retries with backoff live in the provider, so the loop's own timeout must not cut them short.
    timeoutMs: 15 * 60_000,
  });
  if (stop) throw stop;
  if (state.phase === "error" && state.error?.kind !== "bad_json") {
    await appendFile(
      FAILURES,
      `${JSON.stringify({ runId: spec.runId, at: new Date().toISOString(), error: state.error, rounds: state.rounds.length })}
`,
    );
    console.log(
      `${spec.runId}: provider failure (${state.error?.kind}); left for the next resume.`,
    );
    return false;
  }
  const record = recordOf(spec, state, {
    provider: entry.provider,
    providerModel: entry.model,
    startedAt,
    finishedAt: new Date().toISOString(),
    ...counters,
  });
  await appendFile(RUNS, `${JSON.stringify(record)}\n`);
  const last = state.rounds.at(-1);
  console.log(
    `${spec.runId}: ${record.fullFit ? `fit in round ${record.firstFitRound}` : state.phase === "error" ? `error (${state.error?.kind})` : `no fit, best ${Math.round(100 * record.bestFit)}%`}` +
      (last ? `, ${record.calls} calls` : ""),
  );
  return true;
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
