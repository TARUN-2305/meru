# Start here

This pack gives Claude Code everything it needs to build Meru.

| File | What it is |
| --- | --- |
| `CLAUDE.md` | Short rules Claude Code reads automatically every session |
| `docs/HANDOFF.md` | Full spec: architecture, design system, screens, agent loop, build plan |
| `docs/reference/prosody_ref.py` | Verified Python reference for the syllable scanner and Piṅgala's procedures |
| `src/data/metres.json` | 18 metres (17 fixed patterns + anuṣṭubh rule), with gaṇas, yati and prastāra row |
| `src/data/verses.json` | 8 verified verses (all scan correctly) for the Hear screen and tests |
| `src/data/evidence.json` | Every historical claim the UI may show, with status and sources |
| `src/data/test-vectors.json` | Expected outputs for the TypeScript port |

## Setup
1. Create an empty folder `meru`, copy this pack into it, and run `git init`.
2. Open Claude Code in that folder.
3. First prompt: `Do S0 from docs/HANDOFF.md §9. Read §3 first.`
4. Then one session per row of the build plan, for example: `/clear`, then `Do S1. Read HANDOFF §4. Tests first.`

## The live AI loop (set up in S5)
- Keys live in `.env` at the project root (names in `.env.example`). Never commit it, and never give a key a `VITE_`
  prefix.
- Local: run `npm run worker:dev` in one terminal and `npm run dev` in another. The Worker loads only
  `GEMINI_API_KEY`, `GROQ_API_KEY` and `SARVAM_API_KEY` from `.env`; Compose then lists the live models.
- Record a run for offline replay: `npm run record -- --model gemini-flash-lite --metre mandakranta --mode pingala --topic "..."`.
  Model ids are in `worker/models.json`.
- Deploying (S8) needs a free Cloudflare account. Set `ALLOWED_ORIGIN` in `worker/wrangler.jsonc` to the site's origin,
  then run these yourself, so the keys never pass through chat:
  `npx wrangler secret put GEMINI_API_KEY --config worker/wrangler.jsonc` (and the same for `GROQ_API_KEY` and
  `SARVAM_API_KEY`), then `npx wrangler deploy --config worker/wrangler.jsonc`. Build the site with `VITE_PROXY_URL`
  set to the Worker's URL.

## Get one check from a person
Ask someone who reads Sanskrit to look over `src/data/verses.json` and the AI glosses in your recorded traces before the demo.
