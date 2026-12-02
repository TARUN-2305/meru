// RQ1 (RESEARCH §4): can models read metre? Each model gets each verified verse and returns the natural L/G weight
// of every syllable; the checker scores it syllable by syllable and sorts the errors by weight rule. Appends to
// bench/results/scansion.jsonl and skips pairs already done.
//
//   npm run bench:scansion [-- --models gemini-flash-lite,sarvam-105b]
import { appendFile, mkdir, readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { VERSES } from "../src/data";
import { PROVIDERS, findModel } from "../worker/src/adapter";
import { RateGate, doneRunIds, scoreScansion } from "./lib";
import benchModels from "./models.json";
import { benchProvider, type Counters } from "./provider";

const RESULTS = new URL("./results/", import.meta.url);
const OUT = new URL("scansion.jsonl", RESULTS);

export const SCANSION_SYSTEM = [
  "You are an expert in Sanskrit prosody. You read IAST.",
  "Syllable weight rules: a syllable is guru (G, heavy) if its vowel is long (ā ī ū ṝ e ai o au), if it ends in ṃ or ḥ,",
  "or if its vowel is followed by two or more consonants, including across word boundaries. Otherwise it is laghu (L, light).",
  "Aspirates like kh, th, bh count as one consonant.",
  "Give the natural weight of the last syllable too: do not apply the rule that a pāda's last syllable may be either.",
  "Return only JSON matching the schema.",
].join("\n");

export const SCANSION_SCHEMA = {
  type: "object",
  properties: {
    patterns: {
      type: "array",
      items: { type: "string" },
      minItems: 4,
      maxItems: 4,
      description:
        "One string per pāda: the weight of each syllable in order, as L and G with no spaces.",
    },
  },
  required: ["patterns"],
} as const;

const { values } = parseArgs({ options: { models: { type: "string" } } });
const wanted = values.models?.split(",") ?? benchModels.models.map((m) => m.id);
await mkdir(RESULTS, { recursive: true });
const done = doneRunIds(await readFile(OUT, "utf8").catch(() => ""));
const verses = VERSES.filter((v) => v.verified);

await Promise.all(
  benchModels.models
    .filter((m) => wanted.includes(m.id))
    .map(async ({ id, rpm }) => {
      const entry = findModel(id);
      const key = entry && process.env[PROVIDERS[entry.provider].secret];
      if (!entry || !key)
        return console.log(`${id}: no model entry or key, skipped.`);
      const gate = new RateGate(rpm);
      let failuresInARow = 0;
      for (const verse of verses) {
        const runId = `${id}|${verse.id}`;
        if (done.has(runId)) continue;
        const counters: Counters = { calls: 0, retries: 0 };
        const provider = benchProvider(
          entry,
          key,
          gate,
          counters,
          benchModels.temperature,
        );
        const content = [
          "Scan this verse. For each of its four pādas, give the weight of every syllable.",
          ...verse.padas.map((p, i) => `Pāda ${i + 1}: ${p}`),
        ].join("\n");
        let patterns: unknown[] = [];
        let error: string | null = null;
        try {
          const result = await provider.generate({
            system: SCANSION_SYSTEM,
            messages: [{ role: "user", content }],
            schema: SCANSION_SCHEMA,
            signal: new AbortController().signal,
          });
          const json = result.json as { patterns?: unknown };
          patterns = Array.isArray(json?.patterns) ? json.patterns : [];
          if (patterns.length !== 4) error = "reply did not have four patterns";
        } catch (e) {
          error = e instanceof Error ? e.message : String(e);
          if (!/JSON/i.test(error)) {
            console.log(
              `${runId}: provider failure (${error}); left for the next run.`,
            );
            if (++failuresInARow >= 3) {
              console.log(
                `${id}: 3 provider failures in a row; lane stopped. Rerun later.`,
              );
              return;
            }
            continue;
          }
        }
        const padas = verse.padas.map((pada, i) => ({
          pada,
          answer: patterns[i] ?? null,
          ...scoreScansion(pada, patterns[i]),
        }));
        const syllables = padas.reduce((n, p) => n + p.syllables, 0);
        const correct = padas.reduce((n, p) => n + p.correct, 0);
        const record = {
          runId,
          model: id,
          providerModel: entry.model,
          verse: verse.id,
          metre: verse.metre,
          at: new Date().toISOString(),
          error,
          syllables,
          correct,
          padas,
          retries: counters.retries,
        };
        failuresInARow = 0;
        await appendFile(OUT, `${JSON.stringify(record)}\n`);
        console.log(
          `${runId}: ${correct}/${syllables} syllables${error ? ` (${error})` : ""}`,
        );
      }
    }),
);
