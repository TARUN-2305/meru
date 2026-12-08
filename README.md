# Meru: the poet and the prosodist

An LLM writes Sanskrit verse in a chosen metre. Piṅgala's rules of prosody, implemented as a deterministic checker,
scan every syllable as light (laghu) or heavy (guru), mark each one that doesn't fit, and send exact fixes back until
the verse fits. Around that loop, the app teaches Piṅgala's counting procedures: prastāra, uddiṣṭa, naṣṭa and meru.

A project for HS271TA (Indian Knowledge Systems), RV College of Engineering.

## Video

[![Meru launch video](video/youtube/thumbnail.png)](https://youtu.be/Lq33pKuX-As)

Watch on YouTube: https://youtu.be/Lq33pKuX-As (100 s, real recordings of the app). How it was made:
[video/README.md](video/README.md).

## What's inside

- **Hear:** a stylus incises a verse; play its rhythm, then tap it back.
- **Compose:** LLM alone vs LLM + Piṅgala, round by round, with the exact feedback the model receives. Recorded runs
  work offline; live models go through the Worker proxy.
- **Count:** prastāra, uddiṣṭa and naṣṭa, step by step.
- **Meru:** the triangle that counts patterns, and the beat count (mātrā-meru).
- **History:** every live run is saved in your browser when it ends, grouped by day like a chat list. Open one to see
  it again, search, download or import runs. Nothing is uploaded.
- **Evidence:** every historical claim, with its source and status.

Meru checks metre only. Grammar and meaning are not verified, and AI translations are not checked by a Sanskritist.

## Run it

```
npm install
npm run dev          # http://localhost:5173
npm run check        # typecheck, lint, format check, tests
```

Live models need the Cloudflare Worker in `worker/` with your own keys as secrets (names in `.env.example`):
`npm run worker:dev` runs it on port 8787. Without it, Compose replays recorded runs from `public/traces/`.

## Research

`bench/` is the experiment harness (study design in `docs/RESEARCH.md`): `npm run bench -- --pilot`,
`npm run bench:scansion`, `npm run bench:summary`. Results in `bench/results/` are an early pilot, not final results.
