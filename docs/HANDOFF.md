# Meru: the poet and the prosodist (Claude Code handoff)

Prepared 28 Nov 2026 for an Experiential Learning project in HS271TA (Indian Knowledge Systems), RV College of Engineering.
Build with Claude Code, one session per task in §9. Each session reads `CLAUDE.md` plus the sections that task names.

---

## 1. Product in one paragraph

An LLM is a fluent but unreliable poet: it cannot reliably count syllables. Piṅgala's prosody, written down more
than two thousand years ago, is an exact rule system for syllable weight. Meru puts them in a loop. You pick a metre and
a topic, the LLM drafts four lines of Sanskrit (in IAST), and a deterministic Piṅgala engine scans every syllable as
laghu (।) or guru (ऽ), marks each mismatch in vermilion on a palm leaf, and sends exact corrections back. The LLM revises
until every line fits, or until the round limit is reached. Around that loop, the site lets people hear metres, tap
rhythms, and run Piṅgala's counting procedures, which turn out to be binary counting, Pascal's triangle and the
Fibonacci numbers.

**Demo goal (5 minutes):** the class claps a real metre; the app numbers their rhythm with Piṅgala's uddiṣṭa; then
"LLM alone" fails the metre while "LLM + Piṅgala" fixes it live, round by round.

**Audience:** engineering students and faculty with no Sanskrit.

---

## 2. Why this fusion is sound (research grounding)

- LLMs are weak at syllable counting, and tokenization that does not line up with syllables is one cause
  ([STAD paper](https://arxiv.org/html/2604.17105); [lyrics study](https://arxiv.org/pdf/2411.13100)).
- Sanskrit specifically: in [Chandomitra](https://arxiv.org/pdf/2506.00815), GPT-4o with one example produced fully
  metrical anuṣṭubh only 31.24% of the time. Constrained decoding reached 99.86% but lost meaning. **Meru takes the
  third route: generate freely, verify exactly, repair with targeted feedback.** That trade-off is the project's
  argument, so the UI shows it.
- Weight rules and metre data follow [Chandojñānam](https://sanskrit.iitk.ac.in/jnanasangraha/chanda/help)
  (IIT Kanpur). The metre patterns in `src/data/metres.json` were cross-checked against the chanda library's data.
  That library is AGPL-3.0, so **do not copy its code or files into this repo**; our JSON is derived from classical
  definitions and verified independently.
- Piṅgala's procedures and their history: [Shah](https://sanskrit.uohyd.ac.in/Algorithms_in_Ancient_India/Material/Pingala.pdf)
  and [Singh 1985](https://courses.cs.cornell.edu/cs2110/2017fa/L25-Fibonacci/Singh-so-called-Fibs.pdf).

---

## 3. Architecture

```
 Browser (static site, Vite + React)                          Cloudflare Worker (free plan)
 ┌──────────────────────────────────────────────────────┐     ┌──────────────────────────────┐
 │ screens/  Hear · Count · Meru · Compose · Evidence    │     │ POST /v1/generate            │
 │   │                                                   │     │  - CORS: site origin only    │
 │   ▼                                                   │     │  - per-IP rate limit          │
 │ agent/loop.ts  ── state machine ──► providers/        │────►│  - adds API key (secret)      │
 │   │      ▲                    mock | proxy | webllm   │     │  - calls Gemini generate with │
 │   │      │ feedback                                   │◄────│    JSON response schema       │
 │   ▼      │                                            │     └──────────────────────────────┘
 │ prosody/ (pure TS)                                    │
 │   tokenize → syllabify → weigh → match → feedback     │
 │   pratyaya: prastara, uddishta, nashta, meru, matra   │
 │ audio/  rhythm engine + tap capture                   │
 │ data/   metres.json · verses.json · evidence.json     │
 └──────────────────────────────────────────────────────┘
```

### 3.1 Repo layout
```
meru/
  CLAUDE.md
  docs/HANDOFF.md, docs/reference/prosody_ref.py
  src/
    prosody/   tokenize.ts syllabify.ts match.ts feedback.ts pratyaya.ts gana.ts index.ts  (+ *.test.ts)
    agent/     loop.ts prompts.ts schema.ts budget.ts
               providers/ types.ts mock.ts proxy.ts webllm.ts
    audio/     rhythm.ts tap.ts
    design/    tokens.css fonts.css global.css
    components/ Leaf.tsx MetreTrack.tsx SyllableRow.tsx Pothi.tsx MetrePicker.tsx
               EvidenceDrawer.tsx PlayButton.tsx GlyphCheck.tsx
    screens/   Hear.tsx Count.tsx Meru.tsx Compose.tsx Evidence.tsx
    data/      metres.json verses.json evidence.json test-vectors.json
  public/traces/   recorded agent runs (JSON) for demo replay
  worker/          wrangler.toml, src/index.ts
```

### 3.2 Key decisions
| Decision | Choice | Why |
| --- | --- | --- |
| Rendering | SVG + DOM, no canvas | Syllables must be selectable, focusable and screen-reader readable |
| State | `useReducer` per screen; agent loop as a pure reducer | Small app; the loop must be testable without React |
| LLM access | Provider adapter, Worker proxy, `mock` default | Keeps the key off the client; development and demos work without network or credits |
| Model | Gemini Flash-class model on the free tier, ID read from env | Free tier exists; [limits are per project and change](https://ai.google.dev/gemini-api/docs/rate-limits), and model IDs are retired, so never hard-code them |
| Offline fallback | `webllm` provider, lazy-loaded, optional | Runs fully in the browser over WebGPU, but small models are poor at Sanskrit, so it is labelled experimental |
| Input script | IAST internally; Devanagari shown via `@indic-transliteration/sanscript` (MIT) | IAST makes vowel length explicit and is easy to tokenize |

Worker free plan: 100,000 requests/day and 10 ms CPU per invocation; time spent waiting on `fetch` does not count
toward CPU ([limits](https://developers.cloudflare.com/workers/platform/limits/)), so proxying is well within budget.
Gemini free-tier traffic may be used by Google to improve products
([pricing](https://ai.google.dev/gemini-api/docs/pricing)), so never send personal data in prompts.

---

## 4. Prosody core spec (`src/prosody`)

Port `docs/reference/prosody_ref.py` to TypeScript. All expected values are in `src/data/test-vectors.json`.
The reference scanner matched 24 of 24 example pādas across six metres, plus Bhagavad Gītā 1.1 and Meghadūta 1.1.

### 4.1 Tokenize (IAST)
- NFC-normalise and lower-case. Drop everything except IAST letters; spaces and punctuation are ignored, because
  weight is computed across word boundaries.
- Longest match first. Vowels: `ai au ā ī ū ṝ ḹ e o a i u ṛ ḷ`. Consonants include the aspirate digraphs
  `kh gh ch jh ṭh ḍh th dh ph bh` as **single** consonants. Modifiers: `ṃ ṁ ḥ`.
- An unknown character throws `ProsodyInputError` with the character and index (the UI shows it inline).

### 4.2 Syllabify and weigh
- One syllable per vowel. Between two vowels, one consonant starts the next syllable; with two or more, the first
  closes the current syllable.
- **Guru** if the vowel is long (`ā ī ū ṝ ḹ e ai o au`), or the syllable carries `ṃ`/`ḥ`, or the vowel is followed by
  two or more consonants. Otherwise **laghu**.
- The last syllable of a pāda counts as guru for matching (Piṅgala's general rule). Show it with a small "pāda-end"
  marker so users are not confused.
- Return `{ text, weight, index }[]`. `text` is for display; matching uses `weight` only.

### 4.3 Metres and matching
- `kind: "fixed"`: compare position by position with `pattern`, ignoring the final position.
- `kind: "rule"` (anuṣṭubh): 8 syllables; template `????LGG?` for pādas 1 and 3 and `????LGL?` for 2 and 4. Vipulā
  variants are out of scope; say so in the UI.
- `yati` lists segment lengths between caesuras (`[4,6,7]` for mandākrāntā means breaks after syllables 4 and 10).
  Yati is shown, never enforced.
- Gaṇa letters: y=LGG m=GGG t=GGL r=GLG j=LGL bh=GLL n=LLL s=LLG g=G l=L.

### 4.4 Feedback builder (the part that makes the agent work)
Input: required pattern and scanned syllables. Output: a list of issues plus a plain-text block for the LLM.
- Length mismatch → `{type:"length", have, need}`. Align with a Levenshtein alignment over L/G strings and report the
  first insertion or deletion position.
- Weight mismatch → `{type:"weight", index, syllable, have, need, hint}`.
  - Hint for need=G: "lengthen the vowel, add ṃ/ḥ, or follow it with a conjunct consonant".
  - Hint for need=L: "use a short vowel not followed by a conjunct or ṃ/ḥ".
- Real example from the reference engine. Replacing *svādhikārāt* with *adhikārāt* in Meghadūta 1.1 yields one issue:
  syllable 11, "a", is laghu but mandākrāntā needs guru.

LLM-facing block (exact format):
```
Pāda 1 does not fit mandākrāntā.
Required: G G G G L L L L L G G L G G L G G
Yours:    G G G G L L L L L G L L G G L G G
Syllables: kaś cit kān tā vi ra ha gu ru ṇā a dhi kā rāt pra mat taḥ
Fix syllable 11 "a": it is laghu, must be guru (lengthen the vowel, add ṃ/ḥ, or follow it with a conjunct).
```

### 4.5 Piṅgala's procedures (`pratyaya.ts`)
- `prastara(n)` returns rows 1…2ⁿ; row 1 is all-G. Build each row with `nashta`.
- `nashta(n, row)`: for each position, left to right: if row is even write L and halve it; else write G and set row to (row+1)/2.
- `uddishta(pattern)`: k = 1; scan right to left; double k at each syllable; subtract 1 if it is G.
- `binaryValue(pattern)` = Σ 2^i over positions i where pattern[i] = L, with the least significant digit on the
  **left**. Invariant: `uddishta(p) == binaryValue(p) + 1` (tested for n ≤ 8).
- `meru(n)` = row n of binomial coefficients: the number of n-syllable patterns with k laghus.
- `matraCount(m)` = number of L/G sequences totalling m beats (L=1, G=2): 1, 2, 3, 5, 8, 13, 21, 34 for m = 1…8.
- Example: mandākrāntā sits at row 18,929 of 131,072 seventeen-syllable patterns.

---

## 5. Design system

### 5.1 Concept: the scribe and the corrector
South Indian manuscripts were incised on palm leaf with a stylus, then rubbed with lampblack and oil so the letters
showed ([Google Arts & Culture / UNESCO](https://artsandculture.google.com/story/IAUBsKvHCIfh_g)). Meru stages the AI
loop as a manuscript workshop. **The LLM is the scribe**: its lines appear as lampblack on a leaf. **Piṅgala is the
corrector**: his marks are vermilion. Each revision round is a new leaf added to a bound bundle (pothi), so the
history of the conversation is a physical stack you can flip through.

The page itself is indigo, after the most common blue in Indian painting and dyeing. The palette is drawn from pigments
documented in Indian painting: lampblack, Indian yellow, indigo and vermilion
([Asia Society](https://sites.asiasociety.org/education/AsianArt/other.indian.painting.htm)), plus the translucent
maroon of lac ([Scroll](https://scroll.in/article/1086724/vibrant-global-exchange-us-researchers-uncover-the-pigments-in-traditional-indian-paintings)).
This also ties the visual identity to Unit III, "Dyes and Painting Technology".

**Spend boldness in one place: the leaf.** Everything around it stays quiet.

### 5.2 Colour tokens (`tokens.css`)
| Token | Hex | Pigment | Use | Contrast |
| --- | --- | --- | --- | --- |
| `--nila` | `#1E2445` | indigo | page ground | — |
| `--nila-raised` | `#2B335C` | indigo, lighter | controls, drawers | — |
| `--patra` | `#EFE6CC` | leaf-pale | text on indigo | 12.1:1 on nila |
| `--patra-muted` | `#B8B3C9` | — | secondary text on indigo | 7.4:1 on nila |
| `--tala` | `#E4CF96` | palm leaf | leaf surface | — |
| `--tala-edge` | `#B9975A` | dried leaf edge | leaf border, string holes | — |
| `--kajal` | `#221E1A` | lampblack | text and marks on leaf | 10.8:1 on tala |
| `--hingula` | `#C8412B` | vermilion | mismatch marks and strikes (non-text) | 3.2:1 on tala, non-text only |
| `--hingula-ink` | `#9A2B18` | vermilion, deep | error text on leaf | 5.0:1 on tala |
| `--haritala` | `#E8A93A` | Indian yellow | playhead, the syllable being sounded, focus ring | 7.3:1 on nila |
| `--laksha` | `#7C2D3A` | lac | locked (passing) pāda marker, required-pattern row | 6.0:1 on tala |

No other colours. No gradients. The only shadow is the leaf's: `0 1px 0 rgba(255,255,255,.25) inset, 0 6px 18px rgba(0,0,0,.35)`.

**Rejected defaults, so they stay rejected:** a cream page with a serif headline and a clay accent (the common
generated look); a near-black page with one acid accent; a grid of identical rounded cards. Indigo ground with a
single leaf object came out of the subject's own materials.

### 5.3 Type
- **Tiro Devanagari Sanskrit** (OFL; Regular and Italic): verse in Devanagari and IAST, screen titles and the large
  numbers in Count. It was designed for the Murty Classical Library of India and its Latin subset includes diacritics
  for Indian-language transcription ([Fontsource](https://fontsource.org/fonts/tiro-devanagari-sanskrit/about)).
  Self-host via `@fontsource/tiro-devanagari-sanskrit`.
- **Noto Sans** (OFL): UI text only. Self-host the latin, latin-ext and devanagari subsets.
- Scale (px), following the classic typographic scale: 12 · 14 · 16 · 18 · 21 · 24 · 36 · 48 · 60. Body 16/1.55.
  Verse on the leaf 24–36 depending on syllable count, line-height 1.9 to leave room for marks.
- Sentence case everywhere. No all-caps labels, no monospace, no letter-spaced eyebrows.
- **`GlyphCheck` component (dev route `/glyphs`)**: render `Piṅgala ṛ ṝ ḷ ṣ ṭ ḍ ṇ ḥ ṃ ā ī ū ś ñ । ऽ` in both faces.
  Fail the session if any glyph falls back to another font.

### 5.4 Signature components
**Leaf** (`Leaf.tsx`): a horizontal strip with an aspect ratio near 8:1 and fully rounded ends, the colour `--tala`, and
two string holes (circles in `--tala-edge`) at about 1/6 and 5/6 of the width. Texture: two or three faint
`repeating-linear-gradient` fibre lines at 2–4% opacity, nothing more. Text appears "incised": `--kajal` with
`text-shadow: 0 1px 0 rgba(255,255,255,.35)`.

**MetreTrack** (`MetreTrack.tsx`): a row of weight glyphs, `।` for laghu and `ऽ` for guru, centred over each
syllable. Two rows when comparing: *required* (in `--laksha`, above the text) and *found* (in `--kajal`, below). A
mismatch puts a vermilion ring around the found glyph and a short vermilion stroke under the syllable. Laghu is
rendered narrower than guru (width ratio 1:2), so rhythm is visible before anyone reads the glyphs.

**Pothi** (`Pothi.tsx`): the stack of rounds. Earlier leaves sit behind the current one, offset 6 px each, and show
only their vermilion marks. Click or press ←/→ to bring a round forward. The label reads "Round 2 of 5 · 1 fix".

**Yati**: a thin gap (0.6 em) in the syllable row at each caesura, never a symbol.

### 5.5 Motion and sound
- **The one orchestrated moment: Piṅgala's scan.** After each draft arrives, an Indian-yellow playhead sweeps left to
  right across the syllables at the metre's tempo (laghu 180 ms, guru 360 ms). Each syllable ticks
  (laghu: short 660 Hz blip; guru: long 440 Hz tone). Mismatches stamp in vermilion as the playhead passes them.
- Everything else is functional: leaf transitions on round change (200 ms slide) and drawer open/close.
- Reduced motion: no sweep; marks appear at once; sound only on Play.
- Audio never autoplays. The first Play click unlocks the AudioContext.

### 5.6 Voice and copy
Plain verbs, sentence case, no hype. Name actions by what happens: "Compose verse", "Play rhythm", "Show Piṅgala's
steps". Errors say what happened and what to do: "The model didn't reply within 20 s. Try again, or replay a recorded
run." Empty states invite action: "Pick a metre and a topic to start."

### 5.7 Accessibility floor
Each syllable is a focusable `<span>` with `aria-label` such as "syllable 11, a, laghu, should be guru". The metre is
also given as text (for example "G G G G L L L L L G G L G G L G G"). Visible focus uses a 2 px `--haritala` outline.
Keyboard: Space taps rhythm on Hear; ←/→ flip rounds. Layout works at 360 px: the leaf scrolls horizontally inside its
frame, and syllable size never drops below 18 px.

---

## 6. Screens

Navigation: a thin top bar on indigo with the wordmark "Meru" in Tiro, and links Hear · Count · Compose · Evidence.
Content is left-aligned; the leaf is centred as an object.

### 6.1 Hear (home)
```
 Meru                                         Hear  Count  Compose  Evidence
 ───────────────────────────────────────────────────────────────────────────
  Every Sanskrit verse is a rhythm of light and heavy syllables.

  ╭─o──────────────────────────────────────────────────────────o─╮
  │   ऽ  ऽ  ऽ  ऽ  ।  ऽ  ऽ  ऽ   │   ।  ।  ऽ  ऽ  ।  ऽ  ।  ऽ        │
  │  dhar ma kṣe tre ku ruk ṣe tre  sa ma ve tā yu yut sa vaḥ   │
  ╰──────────────────────────────────────────────────────────────╯
   Bhagavad Gītā 1.1 · anuṣṭubh        [ Play rhythm ]  [ Tap along ]

  Tap along: hold Space for a guru, tap for a laghu. Score 7 of 8.
  [ What row is your rhythm in? → Count ]
```
- Verses come from `verses.json` (only `verified: true` entries).
- Tap capture: duration threshold at 1.5× the median tap; a match gives per-syllable ticks and crosses.

### 6.2 Count (Piṅgala's procedures)
Three steps on one page, in order: **List** (prastāra for n = 1…6, animated row by row, click a row to play it) →
**Find the row** (uddiṣṭa trace for any pattern, with the binary side panel) → **Find the pattern** (naṣṭa from a row
number). Puzzle: "Where is mandākrāntā among 131,072 patterns?" Answer: row 18,929, shown with the trace.

### 6.3 Meru
The triangle builds cell by cell. Click a cell (n, k) to list its patterns. A toggle switches to mātrā-meru (beats),
where the counts become 1, 2, 3, 5, 8, 13. Evidence chips cite Halāyudha and Virahāṅka with their status.

### 6.4 Compose (the AI centrepiece)
```
 Compose                                    Model: Gemini Flash (proxy) ▾
 ───────────────────────────────────────────────────────────────────────────
  Metre [ Mandākrāntā ▾ ]  ऽऽऽऽ ।।।।।ऽ ऽ।ऽऽ।ऽऽ       Mode ( LLM alone | LLM + Piṅgala )
  Topic [ The monsoon reaching Bengaluru's lakes           ]  [ Compose verse ]

   ╭─o──────────── Round 3 of 5 ─────────────────────────────────o─╮
   │ 1 ◆ locked                                                     │
   │ 2   ऽ ऽ ऽ ऽ । । । । । ऽ ऽ । ऽ ऽ । ऽ ऽ      (required, lac)      │
   │     ...syllables...                                            │
   │     ऽ ऽ ऽ ऽ । । । । । ऽ ◯। । ऽ ऽ । ऽ ऽ   (found; ◯ vermilion)   │
   │ 3 ◆ locked   4 ◆ locked                                        │
   ╰────────────────────────────────────────────────────────────────╯
     ╰ round 2 ╯╰ round 1 ╯   (pothi stack, vermilion marks only)

   Fit: 3 of 4 pādas · 66 of 68 syllables       ▁▃▆▇  (by round)
   AI translation, not checked by a Sanskritist: "..."
   [ Show what Piṅgala sent back ]   [ Replay recorded run ]
```
- "Show what Piṅgala sent back" reveals the exact feedback text (§4.4). This is the teaching moment.
- "LLM alone" runs one round with no feedback and shows the result in the same leaf, so the contrast is direct.
- Locked pādas (all syllables fit) get a lac diamond and are not sent for revision.

### 6.5 Evidence
A drawer reachable from every screen, plus a full page. Lists `evidence.json` claims with status chips:
**Documented** (kajal outline), **Commentator's reading** (lac), **Modern equivalence** (indigo outline). Each claim
links its sources.

---

## 7. Agent loop spec (`src/agent`)

### 7.1 State machine (pure reducer, tested)
```
idle → drafting → scanning → (all fit) → done
                     │
                     └─(misfit, round < max, budget ok)→ revising → scanning …
                     └─(round == max or budget exhausted)→ done(bestSoFar)
any → error(kind: timeout | rate_limited | bad_json | network) → idle (retry) or replay
```
- `maxRounds` = 5 (setting, 1–8). `timeoutMs` = 20,000 per call.
- **Best so far** = the round with the most matching syllables; it is shown if the loop ends without a full fit.
- Only misfit pādas go back for revision; locked pādas are frozen and sent as context.
- `bad_json` triggers one automatic retry with the message "Return only JSON matching the schema."

### 7.2 Response schema (sent as the JSON response schema)
```json
{ "type": "object",
  "properties": {
    "padas": { "type": "array", "items": { "type": "string" }, "minItems": 4, "maxItems": 4,
               "description": "Four lines of Sanskrit in IAST with diacritics. No Devanagari." },
    "gloss": { "type": "string", "description": "Plain English translation, one sentence per pāda." }
  },
  "required": ["padas", "gloss"] }
```
For revisions, return all four pādas; the client ignores changes to locked pādas.

### 7.3 Prompts (`prompts.ts`)
**System**
```
You are a Sanskrit poet writing in IAST. You write one verse of four pādas in the metre given.
Syllable weight rules: a syllable is guru (heavy) if its vowel is long (ā ī ū ṝ e ai o au), if it ends in ṃ or ḥ,
or if its vowel is followed by two or more consonants, including across word boundaries. Otherwise it is laghu (light).
Aspirates like kh, th, bh count as one consonant. The last syllable of each pāda may be either weight.
Return only JSON matching the schema.
```
**Draft (user)**
```
Metre: {name}. Each pāda has {n} syllables with this weight pattern (L = laghu, G = guru):
{pattern spaced, e.g. G G G G L L L L L G G L G G L G G}
Caesura after syllables {yati positions}.
Example of a scanned pāda: "dhar ma kṣe tre ku ruk ṣe tre" = G G G G L G G G.
Topic: {topic}
Write the verse.
```
**Revise (user)**: the feedback blocks from §4.4 for each misfit pāda, then
`Rewrite only the pādas listed. Keep the meaning. Keep locked pādas exactly as they are.`

### 7.4 Providers
```ts
interface LLMProvider {
  id: 'mock' | 'proxy' | 'webllm';
  label: string;
  generate(req: { system: string; messages: {role:'user'|'assistant'; content:string}[];
                  schema: object; signal: AbortSignal }): Promise<{ json: unknown; usage?: {in:number; out:number} }>;
}
```
- **mock**: replays `public/traces/*.json` turn by turn with realistic delays. The default in dev and the fallback in
  demos. Synthetic traces used for UI work must set `"synthetic": true`, which shows a "synthetic data" chip.
- **proxy**: `fetch(import.meta.env.VITE_PROXY_URL + '/v1/generate')`.
- **webllm**: dynamic `import('@mlc-ai/web-llm')` only when chosen; check `navigator.gpu` first; label it
  "Experimental · runs on your GPU · weak at Sanskrit".

### 7.5 Worker (`worker/src/index.ts`)
- Accept `POST /v1/generate` with `{system, messages, schema}`. Reject bodies over 32 KB.
- CORS: allow only `ALLOWED_ORIGIN` (env). Rate limit: 20 requests per 10 minutes per IP (in-memory map; acceptable
  for a class demo).
- Call Gemini `generateContent` with `responseMimeType: "application/json"` and the schema. Model ID from env
  `GEMINI_MODEL`; key from secret `GEMINI_API_KEY`. Copy the exact model ID from Google AI Studio, because IDs change.
- Never log prompt or response bodies. Return `{json, usage}` or `{error: {kind, message}}`.

### 7.6 Traces (demo insurance)
After S5, record at least three real runs (one anuṣṭubh, one mandākrāntā, one "LLM alone") into `public/traces/`:
```json
{ "id": "mandakranta-monsoon-01", "recordedAt": "ISO date", "provider": "proxy", "model": "<id>",
  "metre": "mandakranta", "topic": "...", "synthetic": false,
  "turns": [ { "round": 1, "request": {"messages": []}, "response": {"padas": [], "gloss": ""}, "latencyMs": 2100 } ] }
```
The Compose screen offers "Replay recorded run" whenever the network fails.

### 7.7 Budget
Show tokens per round when the provider returns usage. Hard stop at `maxRounds`. The proxy rate limit protects the free tier.

---

## 8. Accuracy wording (use exactly)

- Binary: "If guru = 0 and laghu = 1, reading with the least significant digit on the left, the row number is the
  binary value plus one. That is a modern way of seeing Piṅgala's procedure, not a claim that he had binary numbers."
- Meru: "Halāyudha (10th century) read Piṅgala's last rule as building this triangle. Scholars dispute that reading."
- Fibonacci: "Virahāṅka, Gopāla and Hemacandra state this rule, centuries before Fibonacci's Liber Abaci (1202)."
- AI: "Meru checks metre only. Grammar and meaning are not verified."

---

## 9. Build plan (one Claude Code session each)

| Session | Task | Done when |
| --- | --- | --- |
| S0 | Scaffold Vite + React + TS, Vitest, ESLint, routes; copy `src/data/*` | `npm test` and `npm run build` pass on an empty app |
| S1 | Prosody core (§4) | Every vector in `test-vectors.json` passes; all 8 verses in `verses.json` scan to their stored patterns |
| S2 | Design tokens, fonts, `Leaf`, `MetreTrack`, `/glyphs` (§5) | Glyph check shows no fallback; leaf readable at 360 px; contrast values as in §5.2 |
| S3 | Hear screen, rhythm engine, tap capture (§6.1, §5.5) | Gītā 1.1 plays; tap scoring works; reduced-motion respected |
| S4 | Agent reducer, feedback builder, mock provider, Compose UI with a synthetic trace (§6.4, §7.1–7.4) | Reducer tests cover fit, misfit, max rounds, bad JSON and timeout; the pothi flips with the keyboard |
| S5 | Worker + proxy provider; record three real traces (§7.5–7.6) | A live run completes from the deployed site; traces replay offline |
| **Gate** | Review after S5 | If the live loop is unreliable, demo with replayed real traces and move on. If S1–S5 slipped, cut S7's mātrā-meru |
| S6 | Count screen (§6.2) | Prastāra animates for n ≤ 6; mandākrāntā row = 18,929 |
| S7 | Meru + mātrā-meru (§6.3) | Cell click lists the correct patterns; counts 1, 2, 3, 5, 8, 13 |
| S8 | Evidence drawer and page, polish, accessibility pass, deploy (Cloudflare Pages or GitHub Pages) | Lighthouse accessibility ≥ 95; keyboard-only run-through works |

**Saving Claude credits:** start each session with `/clear`; name the HANDOFF sections to read; ask for tests first in
S1 and S4; never ask Claude Code to regenerate the data files; keep the build-plan session prompts short, e.g.
"Do S3. Read HANDOFF §5.5 and §6.1."

---

## 10. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| The LLM's Sanskrit is ungrammatical even when metrical | Say so in the UI (§8); position the project as metre verification; optional future check with vidyut-prakriya |
| The loop does not converge within 5 rounds | Show best-so-far with fit %; that outcome is still a valid demo of the LLM's limits |
| Free-tier limits or model retirement on demo day | Model ID from env; replay recorded traces; mock provider |
| Scanner edge cases (ḷ, Vedic accents, pāda-final consonants) | Scope to classical IAST; throw clear input errors; tests from verified verses |
| Overclaiming history | All claims from `evidence.json` with status chips |
| Design drift into generic UI | §5 tokens only; one bold element (the leaf); review screenshots against §5.2 at S2 and S8 |

---

## 11. References
- Chandomitra benchmark: https://arxiv.org/pdf/2506.00815
- Chandojñānam and weight rules: https://sanskrit.iitk.ac.in/jnanasangraha/chanda/help
- Shah, A History of Piṅgala's Combinatorics: https://sanskrit.uohyd.ac.in/Algorithms_in_Ancient_India/Material/Pingala.pdf
- Singh 1985, Historia Mathematica: https://courses.cs.cornell.edu/cs2110/2017fa/L25-Fibonacci/Singh-so-called-Fibs.pdf
- Sanskrit knowledge-based tools (pāda-final rule): https://arxiv.org/pdf/2406.18276
- Gemini API rate limits: https://ai.google.dev/gemini-api/docs/rate-limits
- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Sanscript.js: https://github.com/indic-transliteration/sanscript.js
- WebLLM: https://github.com/mlc-ai/web-llm
- Tiro Devanagari Sanskrit: https://fontsource.org/fonts/tiro-devanagari-sanskrit/about
- Palm-leaf technique: https://artsandculture.google.com/story/IAUBsKvHCIfh_g
- Pigments in Indian painting: https://sites.asiasociety.org/education/AsianArt/other.indian.painting.htm
