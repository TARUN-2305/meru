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

## Before S5 (the live AI loop)
- Create a Gemini API key in Google AI Studio and copy the exact current Flash model ID.
- Create a free Cloudflare account. Claude Code will set up the Worker; you run
  `npx wrangler secret put GEMINI_API_KEY` yourself so the key never passes through chat.

## Get one check from a person
Ask someone who reads Sanskrit to look over `src/data/verses.json` and the AI glosses in your recorded traces before the demo.
