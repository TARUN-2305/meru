# Meru build plan v2

Prepared 28 Nov 2026. `docs/HANDOFF.md` stays the spec. This file records what has changed since it was written
(versions, models, providers, the "spectacular" layer and the research harness) and replaces HANDOFF §9 as the session
plan. The research design is in `docs/RESEARCH.md`.

---

## 1. Decisions that update the handoff

| Topic | HANDOFF said | Now | Why |
| --- | --- | --- | --- |
| React | 18 | **19.3** | Current release; `motion` 14 supports 18 and 19, and React Three Fiber 9 (if ever used) needs 19 |
| TypeScript | strict | **7.0, strict** | The current Vite template's default; nothing in the toolchain needs an older version |
| Build, tests, lint | Vite, Vitest, ESLint, Prettier | Vite 8, Vitest 5, **oxlint**, Prettier 3 | Scaffolded in S0 from `create-vite` 9.4 (react-ts), which now ships oxlint instead of ESLint |
| Routing | not specified | Own History API router in `src/router/` | Six fixed routes with no parameters; avoids a dependency |
| LLM providers | Gemini via Worker | **Gemini, Groq and Sarvam** through one OpenAI-compatible adapter in the Worker | All three accept OpenAI-style chat requests; one code path, with a per-provider allowlist |
| Gemini model | "Flash, ID from env" | `gemini-3.8-flash` and `gemini-3.5-flash-lite`, both offered live; Flash-Lite is the reliable one. Never `gemini-2.5-*` | 2.5 Flash and Pro are deprecated, and their requests get rerouted from 1 Dec 2026 |
| Experiments | — | New `bench/` Node harness that reads `.env` locally | Needed for the paper; keys never reach the browser |
| Motion | one orchestrated moment | **one signature moment per screen** (Section 3) | The brief now asks for spectacular; each moment must teach something |

Model IDs live in env vars and in `bench/models.json`, never in source. Confirm each provider's JSON mode in the S5
spike: Groq `openai/gpt-oss-120b` has strict `json_schema`; `llama-3.3-70b-versatile` has JSON-object mode only; Sarvam
does not document JSON mode. Where the schema is not enforced, validate on the client and use the existing `bad_json`
retry (HANDOFF §7.1).

---

## 2. API keys: what is there and how to use it well

Inventory of `.env` (names only; values were never printed). `.env` is gitignored.

| Variable | Provider | Role in Meru |
| --- | --- | --- |
| `GEMINI_API_KEY` | Google AI Studio | Default live poet in Compose; two research models |
| `GROQ_API_KEY` | Groq | Fast poet (`openai/gpt-oss-120b`, strict JSON) for the live demo; two research models |
| `GROQ2`, `GROQ3`, `GROQ4` | Groq | **Do not use.** Groq limits are per organization, so extra keys in one organization add nothing, and keys from extra accounts used to multiply limits break Groq's acceptable-use policy. Consider revoking them. |
| `SARVAM_API_KEY` | Sarvam | (1) `sarvam-105b`, an Indian-built poet for comparison; (2) **Sarvam Translate** (`sarvam-translate:v1`, lists Sanskrit `sa-IN`) as an independent second translation and the meaning-drift metric; (3) **Saaras v4** speech-to-text (lists `sa-IN`) for the optional Chant screen |
| `GAJ_SPEECH_ENGINE` | — | A setting (`auto`) from another project. Not used here. |

**Do not use Sarvam's Bulbul TTS for verse.** Sanskrit is not among its languages, and reading Devanagari as `hi-IN`
would apply Hindi schwa deletion, which changes syllable counts and breaks the metre. The Web Audio rhythm engine is the
accurate sound.

**Using the keys efficiently:**
- Send only misfit pādas for revision, with locked pādas as context (HANDOFF §7.1), so later rounds stay short. Each
  revision sends the draft request plus the latest round only, so the prompt stays the same size every round.
- Keep reasoning low: Gemini 3.8 Flash `low` (it cannot be turned off; `minimal` is rejected), Flash-Lite `low`.
  **Sarvam: reasoning off** (`reasoning_effort: null`). With reasoning on it fills JSON fields with `"..."`, and without
  JSON mode its reasoning uses the whole token budget (S5 finding, RESEARCH §5).
- Live demo: Gemini 3.5 Flash-Lite answers in 1–2 s and is the safest live poet; Groq is fast but hits its per-minute
  limit within one loop; Gemini 3.8 Flash was overloaded (HTTP 503) on 2 Dec 2026. A recorded trace if any fails.
- Research: run from `bench/` with one concurrency limit per model, set below its RPM. Back off on 429 and stop on
  Sarvam 402 (credit exhausted). Write append-only JSONL and resume from it, so interrupted runs are never paid twice.
- Read keys server-side only: the Worker uses `wrangler secret put` in production and, locally, `npm run worker:dev`,
  which loads only the three declared secrets from `.env`; `bench/` and `npm run record` run with `--env-file=.env`. **Never prefix a key with `VITE_`**, because Vite bundles every `VITE_` variable into the
  browser.

---

## 3. The spectacular layer

Each screen gets one signature moment. The palette stays HANDOFF §5.2's pigments. Each moment must teach the idea on
its screen, have a reduced-motion version that shows the end state at once, and hold 60 fps on a mid-range laptop.

| Screen | Signature moment | What it teaches | Tech |
| --- | --- | --- | --- |
| Hear | **Incision.** A stylus point incises Gītā 1.1 into the leaf syllable by syllable, in rhythm, then lampblack is rubbed across and the letters darken into view. ।/ऽ glyphs stamp above each syllable with its tone. | How palm leaves were written, and that verse is rhythm | SVG mask wipe, `motion`, Web Audio |
| Count | **131,072 leaves.** Start with the 2 patterns of length 1 and zoom out through every length up to 17, as a field of tiny ।/ऽ rows. The camera then dives to row 18,929, where mandākrāntā lights up, with its binary readout beside it. | How large prastāra gets, and that uddiṣṭa locates any row exactly | One `<canvas>` (aria-hidden) plus a DOM text equivalent |
| Meru | **The mountain.** The triangle builds row by row. Vermilion threads carry each pair of numbers down into their sum. The mātrā toggle sweeps Indian-yellow diagonals that add up to 1, 2, 3, 5, 8, 13. | Pascal's triangle and the Fibonacci numbers as Piṅgala-tradition counting | SVG, `motion` layout and stagger |
| Compose | **The corrector's pass.** The scan sweep and ticks of HANDOFF §5.5. Rounds stack as a real pothi on a string and flip in 3D. In the duel, "LLM alone" and "LLM + Piṅgala" leaves sit side by side and their fit meters race. | Why exact feedback beats fluency | SVG, CSS 3D transforms, `motion` |
| Chant (optional) | **Your voice, scanned.** Recite a verse; its waveform rises, syllable onsets snap to ।/ऽ, and Meru reports whether heavy syllables really lasted about twice as long as light ones. | Laghu and guru as time, not just notation | Sarvam Saaras STT, Web Audio analyser |

**Changes to HANDOFF §5, approved by the user on 28 Nov 2026.** These are the only exceptions; everything else in
HANDOFF §5 and Rule 6 still holds.
1. One soft radial lamplight pool on the indigo, behind the leaf, during signature moments only. This is the one
   gradient allowed, and it uses only existing tokens (for example `--haritala` at low opacity fading to `--nila`).
2. A decorative `<canvas>` for the Count field. HANDOFF §3.2 says no canvas, but that rule exists to keep syllables
   accessible. This canvas holds no text a user needs: it is `aria-hidden`, and a text equivalent sits beside it.
   Every syllable a user reads or focuses stays in SVG or the DOM.
3. CSS 3D perspective for the pothi flip.
4. One signature moment per screen (the table above) instead of only one in the whole app.

Not planned: Three.js. SVG, CSS 3D and one canvas can carry all of the above. Add React Three Fiber only if a later
review finds a moment that truly needs real 3D.

---

## 4. Design skills (installed in `.claude/skills/`)

| Skill | Source and licence | Use it for |
| --- | --- | --- |
| `impeccable` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) v4.11.1, Apache-2.0 | `/impeccable shape` before each screen; `critique` and `audit` after; `animate` and `overdrive` for the signature moments; `polish` before the demo. Its rule is "the brief wins", so HANDOFF §5 tokens override its taste. |
| `web-design-guidelines` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) v1.1.0, MIT | File-by-file review against Vercel's interface guidelines (focus, forms, motion, accessibility) at S8 |
| `animate` | [motiondivision/ai-kit](https://github.com/motiondivision/ai-kit) `skills/animate`, MIT | Correct `motion/react` usage, performance and reduced-motion rules when building animations |

Impeccable's helper commands (`context`, `shot`, `detect`) run a native binary that the launcher downloads from
Impeccable's GitHub releases on first use and checks against SHA-256 sums pinned in the skill. It has not been run
yet. The first S2 session asks you before running it. Without it, the skill falls back to reading `PRODUCT.md` and
`DESIGN.md` directly.

Before S2, write `PRODUCT.md` (audience, demo goal, the five screens) and `DESIGN.md` (HANDOFF §5 condensed, plus any
amendments you approve) at the root, so every design command reads the same brief.

---

## 5. Sessions

One Claude Code session per row. Start each with `/clear` and name the sections to read.

| # | Task | Read | Done when |
| --- | --- | --- | --- |
| S0 ✓ | Scaffold Vite + React 19 + TS 7, Vitest, oxlint, Prettier, routes for the five screens, `/glyphs` | HANDOFF §3 · PLAN §1 | `npm test` and `npm run build` pass on the empty app. Done 28 Nov 2026 |
| S1 ✓ | Prosody core, tests first | HANDOFF §4 | Every vector in `test-vectors.json` passes; all 8 verses scan to their stored patterns. Done 28 Nov 2026, with F1–F3 feedback levels |
| S2 ✓ | `PRODUCT.md`, `DESIGN.md`, tokens, fonts, `Leaf`, `MetreTrack`, `/glyphs` | HANDOFF §5 · PLAN §3–4 | No glyph fallback; leaf readable at 360 px; `/impeccable critique` has no high-severity issues. Done 28 Nov 2026; critique run in-thread (helper binary not run) |
| S3 ✓ | Hear: rhythm engine, tap capture, **Incision** | HANDOFF §5.5, §6.1 · PLAN §3 | Gītā 1.1 plays and incises; tap scoring works; reduced motion shows the end state. Done 28 Nov 2026. Tap scoring uses gaps between taps, not hold length, so microphone claps work too (see `src/audio/tap.ts`) |
| S4 ✓ | Agent reducer; mock provider; Compose with pothi and duel on a synthetic trace; `MetreTrack` aligns columns when the length is wrong (full alignment path, not just the first gap). F1–F3 feedback levels already exist from S1 | HANDOFF §6.4, §7.1–7.4 | Reducer tests cover fit, misfit, max rounds, bad JSON and timeout; the pothi flips with ←/→. Done 28 Nov 2026; the reducer also has the study's `resample` mode (B1) |
| S5 ✓ | Worker with OpenAI-compatible adapter for Gemini, Groq and Sarvam (allowlisted models); proxy provider; record three real traces | HANDOFF §7.5–7.6 · PLAN §1–2 | A live run completes for each provider; traces replay offline. Done 2 Dec 2026: full loops recorded for Gemini 3.5 Flash-Lite (4), Sarvam and Groq; 3.8 Flash answered once, then was overloaded. Model settings in `worker/models.json` |
| S5b (harness done; pilot 185 of 250) | `bench/` harness: runner, conditions B0–F3, resumable JSONL, rate limiting; RQ1 scansion test; **start the pilot** | RESEARCH §4–6 | Pilot of 250 runs completes; a summary table prints. 2 Dec 2026: 185 runs recorded. Gemini 3.8 Flash was overloaded all day (0 runs) and Groq GPT-OSS stopped on rate limits; rerun `npm run bench -- --pilot` to fill the gaps |
| Gate | Review | — | If the live loop is unreliable, demo from recorded traces. If behind schedule, cut Chant and mātrā-meru |
| S6 ✓ | Count, with **131,072 leaves** | HANDOFF §6.2 · PLAN §3 | Prastāra animates for n ≤ 6; mandākrāntā = row 18,929; zoom holds 60 fps |
| S7 ✓ | Meru, with **the mountain** and mātrā-meru | HANDOFF §6.3 | Cell click lists the right patterns; counts 1, 2, 3, 5, 8, 13 |
| S8 | Evidence drawer and page; accessibility pass; `web-design-guidelines` review; `/impeccable polish`; deploy | HANDOFF §6.5, §5.7 | Lighthouse accessibility ≥ 95; keyboard-only run-through works |
| S9 | Full experiment grid; analysis script; figures; fill RESEARCH §6 results | RESEARCH §5 | All runs logged; every reported number has a 95% CI |
| S10 | Optional: Chant screen (Saaras STT) and Sarvam Translate "second opinion" gloss | PLAN §2–3 | A recited Gītā 1.1 scans correctly end to end |

Start S5b as soon as S5 works: at free-tier daily caps the full grid takes days, so the experiments run in the
background while S6–S8 are built.

---

## 6. Checks for every UI session

- Look at the rendered result in the browser at 1440 px and 360 px, not just the code.
- Run `/impeccable audit` on the screen you touched. Fix high-severity items before moving on.
- Toggle `prefers-reduced-motion` and check that the end state appears at once and that no audio autoplays.
- Check the accuracy wording against HANDOFF §8 and `src/data/evidence.json`.
