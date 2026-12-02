// Summarises bench/results into src/data/pilot.json for the video's research section: full-fit rate by condition
// (repair pilot) and syllable accuracy by model (RQ1). Rerun before rendering so the numbers match the files.
import { readFile, writeFile, mkdir } from "node:fs/promises";

const read = async (name) =>
  (await readFile(new URL(`../../bench/results/${name}`, import.meta.url), "utf8").catch(() => ""))
    .split("\n")
    .filter(Boolean)
    .flatMap((l) => {
      try {
        return [JSON.parse(l)];
      } catch {
        return [];
      }
    });

const runs = await read("runs.jsonl");
const scans = await read("scansion.jsonl");
const conditions = ["B0", "B1", "F1", "F2", "F3"].map((id) => {
  const rs = runs.filter((r) => r.condition === id);
  return { id, n: rs.length, fullFit: rs.length ? rs.filter((r) => r.fullFit).length / rs.length : 0 };
});
const LABEL = {
  "gemini-flash-lite": "Gemini 3.5 Flash-Lite",
  "gemini-flash": "Gemini 3.8 Flash",
  "groq-gpt-oss": "GPT-OSS 120B",
  "groq-qwen": "Qwen 3.8 27B",
  "sarvam-105b": "Sarvam 105B",
};
const models = [...new Set(scans.map((s) => s.model))].map((m) => {
  const rs = scans.filter((s) => s.model === m);
  const syl = rs.reduce((a, s) => a + s.syllables, 0);
  return { model: LABEL[m] ?? m, verses: rs.length, accuracy: rs.reduce((a, s) => a + s.correct, 0) / syl };
});
models.sort((a, b) => b.accuracy - a.accuracy);
await mkdir(new URL("../src/data/", import.meta.url), { recursive: true });
const out = { generatedAt: new Date().toISOString(), runs: runs.length, conditions, scansion: models };
await writeFile(new URL("../src/data/pilot.json", import.meta.url), `${JSON.stringify(out, null, 2)}\n`);
console.log(JSON.stringify(out, null, 1));
