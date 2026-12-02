// Records a real agent run into public/traces/ (HANDOFF §7.6), so Compose can replay it offline. Calls the provider
// directly through the Worker's adapter, with keys read from .env by `npm run record`:
//
//   npm run record -- --model gemini-flash --metre mandakranta --mode pingala --topic "The monsoon reaching Bengaluru's lakes"
//
// Options: --rounds N (default 5), --timeout ms (default 20000, as in the app), --keep-errors (save a run that ended in
// an error). Never prints keys; prints only the verse, the fit per round and the outcome.
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import type { Mode } from "../src/agent/loop";
import { ProviderError, type LLMProvider } from "../src/agent/providers/types";
import { runLoop } from "../src/agent/run";
import type { Trace, TraceIndexEntry, TraceTurn } from "../src/agent/trace";
import { METRES, metreById } from "../src/data";
import { PROVIDERS, callModel, findModel } from "../worker/src/adapter";

const TRACES = new URL("../public/traces/", import.meta.url);

const { values } = parseArgs({
  options: {
    model: { type: "string" },
    metre: { type: "string", default: "mandakranta" },
    mode: { type: "string", default: "pingala" },
    topic: { type: "string" },
    rounds: { type: "string", default: "5" },
    timeout: { type: "string", default: "20000" },
    "keep-errors": { type: "boolean", default: false },
  },
});

const entry = findModel(values.model ?? "");
const mode = values.mode as Mode;
if (!entry)
  fail(`Unknown --model. Choose one of the ids in worker/models.json.`);
if (!METRES.some((m) => m.id === values.metre)) fail(`Unknown --metre.`);
if (mode !== "alone" && mode !== "pingala")
  fail(`--mode must be alone or pingala.`);
if (!values.topic)
  fail(`Give a --topic. Leave out names and personal details.`);
const secret = PROVIDERS[entry.provider].secret;
const key = process.env[secret];
if (!key)
  fail(
    `${secret} is not set. Run through \`npm run record\`, which loads .env.`,
  );

const metre = metreById(values.metre);
const maxRounds = Number(values.rounds);
const turns: TraceTurn[] = [];
let round = 1;

/** Calls the model and records every turn, including failures, in the order the loop sees them. */
const provider: LLMProvider = {
  id: "proxy",
  label: entry.label,
  async generate({ system, messages, schema, signal }) {
    const started = Date.now();
    const request = { messages: messages.map((m) => ({ ...m })) };
    try {
      const result = await callModel(
        entry,
        key,
        { system, messages, schema },
        { signal },
      );
      turns.push({
        round,
        request,
        response: result.json,
        latencyMs: Date.now() - started,
        usage: result.usage,
      });
      return { json: result.json, usage: result.usage };
    } catch (error) {
      // With no outer signal, an abort here means the loop's timeout fired.
      const kind = error instanceof ProviderError ? error.kind : "timeout";
      const message =
        error instanceof ProviderError
          ? error.message
          : "The model didn't reply in time.";
      turns.push({
        round,
        request,
        error: { kind, message },
        latencyMs: Date.now() - started,
      });
      throw error;
    }
  },
};

const state = await runLoop({
  provider,
  config: { metre, topic: values.topic, mode, maxRounds, level: "full" },
  timeoutMs: Number(values.timeout),
  onState: (s) => {
    round = s.rounds.length + 1;
  },
});

for (const r of state.rounds) {
  console.log(
    `Round ${r.round}: ${r.fitPadas}/4 pādas, ${r.fitSyllables}/${r.totalSyllables} syllables`,
  );
  for (const pada of r.padas) console.log(`  ${pada}`);
}
console.log(
  `Outcome: ${state.phase}${state.endReason ? ` (${state.endReason})` : ""}${state.error ? `: ${state.error.kind}` : ""}`,
);

if (state.phase !== "done" && !values["keep-errors"]) {
  fail(
    "Not saved: the run ended in an error. Try again later, or pass --keep-errors.",
  );
}

const date = new Date();
const id = `${metre.id}-${mode}-${entry.id}-${date.toISOString().slice(0, 10)}`;
const trace: Trace = {
  id,
  recordedAt: date.toISOString(),
  provider: entry.provider,
  model: entry.model,
  label: entry.label,
  metre: metre.id,
  mode,
  level: "full",
  maxRounds,
  topic: values.topic,
  synthetic: false,
  note: `Recorded live on ${date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} with ${entry.label}. The verse is model output: Meru checks its metre only, not its Sanskrit.`,
  outcome: {
    phase: state.phase,
    endReason: state.endReason,
    fitSyllables: state.rounds.map((r) => r.fitSyllables),
  },
  turns,
};
await writeFile(
  new URL(`${id}.json`, TRACES),
  `${JSON.stringify(trace, null, 2)}\n`,
);

const indexUrl = new URL("index.json", TRACES);
const index = JSON.parse(await readFile(indexUrl, "utf8")) as TraceIndexEntry[];
const indexEntry: TraceIndexEntry = {
  id,
  file: `${id}.json`,
  metre: metre.id,
  mode,
  topic: values.topic,
  model: entry.model,
  label: entry.label,
  synthetic: false,
};
const rest = index.filter((e) => e.id !== id);
// Real recordings first: Compose offers them before the synthetic examples.
const next = [
  ...rest.filter((e) => !e.synthetic),
  indexEntry,
  ...rest.filter((e) => e.synthetic),
];
await writeFile(indexUrl, `${JSON.stringify(next, null, 2)}\n`);
console.log(`Saved public/traces/${id}.json`);

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
