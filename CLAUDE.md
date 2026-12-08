# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Meru: the poet and the prosodist

An interactive web app for an Indian Knowledge Systems course (HS271TA, RV College of Engineering).
An LLM drafts Sanskrit verse in a chosen metre. Piṅgala's prosody rules, implemented as a
deterministic checker, scan every syllable and send precise corrections back until the verse fits.
Around that loop, the site teaches Piṅgala's counting procedures: prastāra, uddiṣṭa, naṣṭa and meru.

**Scope:** `..\CLAUDE.md` (in `Downloads`) is a separate brief for a documentary video. It does not apply in this
folder. Here, this file and `docs/HANDOFF.md` take precedence: no Remotion, no video pipeline, no Nafay3D skills.

## Spec map
The full spec is `docs/HANDOFF.md`. Read only the section a task names; do not read the whole file each session.
§3 architecture and repo layout · §4 prosody engine · §5 design system (tokens, type, Leaf/MetreTrack/Pothi, motion) ·
§6 screens · §7 agent loop, prompts, providers, Worker, traces · §8 exact accuracy wording · §10 risks.
- `docs/PLAN.md` overrides HANDOFF where they differ: versions, models and providers (§1), API keys (§2), signature
  animations (§3), design skills (§4), and the session table S0–S10 (§5), which replaces HANDOFF §9.
- `docs/RESEARCH.md` is the study design behind `bench/`: conditions B0–F3, models, metres, metrics.
- `START_HERE.md` has the pre-S5 setup.

## Architecture in brief
- `src/prosody/` is the core: tokenize → syllabify → weigh → match → feedback, plus `pratyaya.ts` (prastāra, uddiṣṭa,
  naṣṭa, meru, mātrā count); import it from `src/prosody/index.ts`. It is a TypeScript port of
  `docs/reference/prosody_ref.py` with two deliberate differences; keep them:
  - Digraphs and diphthongs never join across a space ("vāk hi" is k + h; "rāma iti" keeps a, i apart).
  - After ṃ/ḥ the display text leaves the cluster to the next syllable ("taḥ pra").

  A differential run on 5,000 random pādas matched the reference everywhere else. `feedback.ts` takes a level
  (`binary`, `pattern`, `full`), which gives the study's conditions F1–F3.
- Design system: tokens, fonts and base styles in `src/design/`; `DESIGN.md` explains them and `PRODUCT.md` holds
  product truth (Impeccable reads both). `Leaf` is the palm leaf; `MetreTrack` is one pāda, a one-row ARIA grid with
  roving focus (one tab stop, arrows between syllables). Layout helpers live in `src/components/verse.ts`. The
  dev-only `/glyphs` page checks every face for font fallback and shows leaf specimens.
- `src/audio/`: `rhythm.ts` (pure schedule), `tap.ts` (scores taps by the gap to the next tap, which also works for
  microphone claps), `onset.ts` (pure clap detection), plus the browser-only `player.ts` (Web Audio, created only on a
  click) and `clap.ts` (microphone). Hear's behaviour is the pure state machine in `src/screens/hear/moment.ts`
  (rest → incise → rub, and tap → scored); the component only drives timers and measures positions.
- Hear shows only Gītā 1.1 and Meghadūta 1.1. The other verses in `verses.json` say "re-verify before display", so
  they wait for a Sanskrit reader.
- `src/data/index.ts` gives typed `METRES`, `VERSES` and `metreById`. Syllable indices are 0-based in data and 1-based
  in any text shown to people or the LLM.
- `src/agent/loop.ts` is a pure reducer (idle → drafting → scanning → revising … → done, or error) with modes
  `alone` (B0), `pingala` (F1–F3 by feedback level) and `resample` (B1). Passing pādas lock and the client ignores model
  changes to them. `nextMessages()` sends the draft request plus the latest round only (a fixed-size prompt, kept
  inside free-tier token limits). `run.ts` drives it against any
  `LLMProvider`, with a 20 s timeout, one bad-JSON retry, cancel by `AbortSignal`, and an `afterScore` hook where
  Compose plays its scan sweep. It runs unchanged in Node, which is what `bench/` uses. `schema.ts` validates every
  reply; never trust a provider's schema mode.
- `src/agent/providers/mock.ts` replays a trace from `public/traces/` (listed in `index.json`, real recordings first).
  Real traces come from `scripts/record-trace.ts` and store their `outcome`; synthetic ones are hand-edited
  public-domain verses, flagged `"synthetic": true` with a note and shown with a "synthetic data" chip.
  `src/agent/traces.test.ts` replays every trace and checks it ends exactly as recorded. Traces are generated data:
  Prettier skips them; re-record rather than hand-edit.
- `src/agent/providers/proxy.ts` calls the Worker with only `{model, messages}` and maps its error kinds
  (`upstream` = the provider refused: bad key, no credit, overloaded).
- Compose (`src/screens/Compose.tsx`): metre, poet, topic, mode (LLM alone, LLM + Piṅgala, side by side), rounds, sound.
  The poet picker lists recorded runs (grouped by model, offline) and the live models the Worker reports; the topic
  is editable only for live models. A failed live run offers "Replay recorded run". The `Pothi` component holds the
  rounds as tabs (←/→/Home/End) showing only vermilion marks, with the current round on the front leaf.
- `src/history/`: live runs from Compose are saved when they end (also stopped or failed ones) in the browser's
  IndexedDB (`db.ts`; nothing leaves the device). A `SavedRun` (`runs.ts`, pure and tested) holds each side's final
  `LoopState`, shown as-is when opened, and a replayable `Trace` recorded by `providers/recording.ts` (which
  `scripts/record-trace.ts` also uses). The History page (`/history`) groups runs by day; `/compose?run=<id>` opens one
  (`useSearchParam` in `src/router/history.ts`). Recorded replays are not saved. Tests use `fake-indexeddb`.
- `worker/` is a Cloudflare Worker. `src/index.ts` holds only the default export (Workers treat named exports as
  entrypoints); `src/handler.ts` does CORS, an origin check, a 32 KB body cap and a per-IP rate limit, and fixes the
  system prompt and verse schema itself. `GET /v1/models` lists app models whose key is set; `POST /v1/generate` goes
  through `src/adapter.ts`, one OpenAI-compatible adapter for Gemini, Groq and Sarvam that `scripts/` and `bench/`
  reuse. It waits out one short `Retry-After` on 429. The allowlist and per-model settings (JSON mode, reasoning) are
  `worker/models.json`; Sarvam needs reasoning off (RESEARCH §5).
- `bench/` is the experiment harness. It runs in Node, reads `.env`, reuses `src/prosody`, the agent loop and the
  Worker's adapter, and writes append-only JSONL so runs can resume. Provider-side failures are retried and never
  recorded as results; `bench/lib.ts` holds the grid, pacing, RQ1 scoring by weight rule and the summary statistics.
- `public/traces/` holds recorded runs that the `mock` provider replays. It is the demo fallback when the network fails.
- `src/data/*.json` is the source of truth for tests (`test-vectors.json`, `verses.json`), metre definitions
  (`metres.json`) and every historical claim the UI shows (`evidence.json`).

## Stack
- Vite 8 + React 19 + TypeScript 7 (strict). Plain CSS with custom properties from `src/design/tokens.css`. No
  Tailwind, no UI kit, no router library: `src/routes.ts` lists the routes and `src/router/` is a small History API router.
- Motion: `motion` (Framer Motion) only for the scan sweep and leaf transitions.
- Audio: Web Audio API directly.
- Tests: Vitest 5. Tests run in Node by default; component tests begin with `// @vitest-environment jsdom`.
- Lint: oxlint (`.oxlintrc.json`, with the React hooks and jsx-a11y rules). This replaces the handoff's ESLint: the
  current Vite template ships oxlint. Format: Prettier defaults; `.prettierignore` keeps it off `src/data/`,
  `public/traces/`, `docs/` and Markdown.
- LLM: provider adapter in `src/agent/providers/` (`mock`, `proxy`). Compose defaults to a recorded run.
- Proxy: Cloudflare Worker in `worker/` (wrangler 4, config `worker/wrangler.jsonc`). Keys live only there, as secrets.
- Scripts: `tsx` runs TypeScript in Node (`scripts/`, later `bench/`); `tsconfig.tools.json` typechecks `worker/src`
  and `scripts/`.

## Commands
- `npm run dev` (port 5173; `/glyphs` exists only here), `npm test`, `npm run build`
- `npm run check` runs typecheck, lint, format check and tests; run it before calling a task done. `npm run format` fixes
  formatting.
- One test file: `npx vitest run src/prosody/match.test.ts`. One test by name: `npx vitest run -t "uddishta"`
- Proxy: `npm run worker:dev` (port 8787) from the root. It loads only the three secrets declared in
  `worker/wrangler.jsonc` from `.env`. `wrangler dev` leaves its node and workerd processes running when its shell is
  killed, so stop whatever listens on 8787 afterwards. In development Compose calls `http://localhost:8787`.
- Record a live run for replay: `npm run record -- --model <id> --metre <id> --mode alone|pingala --topic "..."`.
- Env: `VITE_PROXY_URL` (frontend, production builds); `ALLOWED_ORIGIN` and `RATE_LIMIT` (Worker vars). Names are in
  `.env.example`. The user runs `npx wrangler secret put <NAME> --config worker/wrangler.jsonc` themselves; never ask
  for or handle a key, and never print `.env` values. `bench/` and `npm run record` read `.env` with `--env-file`.
  Never give a key a `VITE_` prefix, because Vite bundles those into the browser. Use `GROQ_API_KEY` only; never
  rotate `GROQ2`–`GROQ4` (see PLAN §2). Prompts go to free tiers: never put personal data in a topic.
- Experiments: `npm run bench -- --pilot` (or `--full`; `--models a,b`, `--limit n`, `--dry`), `npm run bench:scansion`
  (RQ1), `npm run bench:summary`. Results append to `bench/results/*.jsonl`; rerunning resumes. Pacing and temperature
  are in `bench/models.json`, topics in `bench/topics.json`; pure logic in `bench/lib.ts` is unit-tested.
- When a test disagrees with the data, check the reference: `python -I -c "import sys; sys.path.insert(0, 'docs/reference'); import prosody_ref as p; print(p.scan('dharmakṣetre kurukṣetre'))"`

## Rules
1. `src/prosody/` is pure TypeScript: no React, no I/O. Every function there has tests driven by `src/data/test-vectors.json`.
2. Never edit `src/data/*.json` by hand. They were generated and verified (see `docs/reference/prosody_ref.py`). If a test disagrees with the data, the code is wrong.
3. Never put an API key in frontend code, `.env` files committed to git, or traces.
4. Accuracy: never write that Piṅgala "invented binary". Use the evidence wording in HANDOFF §8. Every historical claim shown in the UI must come from `src/data/evidence.json`.
5. The app checks metre only. Never label a generated verse as grammatical or correct Sanskrit. AI glosses are labelled "AI translation, not checked by a Sanskritist".
6. Design: follow HANDOFF §5 tokens. No new colours, no all-caps labels, no card grids, no gradients, no drop shadows except the leaf's. The only exceptions are the four approved in PLAN §3: the lamplight pool, the aria-hidden Count canvas, the CSS 3D pothi flip, and one signature moment per screen.
7. Respect `prefers-reduced-motion`: the scan sweep becomes instant, and audio never autoplays.
8. Keep components small. Prefer editing a file to rewriting it. Show a diff summary at the end of each task.

## Design skills (`.claude/skills/`)
- `impeccable`: `/impeccable shape` before building a screen; `critique`, `audit` and `polish` after. HANDOFF §5 and
  `DESIGN.md` are the brief and win over its defaults. Its helper binary has not been run yet: ask the user before the
  first `scripts/impeccable` command, and use the skill's documented fallback if they decline.
- `web-design-guidelines`: review checklist for accessibility and interaction at S8.
- `animate` (Motion's AI Kit): correct `motion/react` usage and reduced-motion handling for the signature moments.

## Glossary
laghu (L, light syllable, 1 mātrā), guru (G, heavy, 2 mātrās), pāda (quarter-verse line), gaṇa (group of 3 syllables),
yati (caesura), prastāra (ordered list of all L/G patterns), uddiṣṭa (pattern → row number), naṣṭa (row number → pattern),
meru (triangle counting patterns), mātrā-meru (counting by beats), IAST (romanisation with diacritics).
