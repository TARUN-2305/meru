# Meru product video

A 100-second launch video for Meru: real runs of the app, recorded with Playwright, composed in Remotion with
motion graphics, two three.js shots and an original score made in code. 1920 × 1080, 30 fps, H.264 + AAC.

Watch it: https://youtu.be/Lq33pKuX-As

## Rebuild

From this folder, with the app running (`npm run dev` and, for the live run, `npm run worker:dev` in the repo root):

```
npm install
npm run capture      # records public/captures/*.webm with the installed Chrome
npm run score        # writes public/score.wav
node capture/pilot-data.mjs   # refreshes the research numbers from bench/results
npm run studio       # preview and scrub
npm run render       # out/meru-launch.mp4
```

## Shot list (Shot Director format, cut to a 96 BPM bar grid: one bar = 2.5 s)

| # | In | Beat / purpose | Picture | Move | Cut cue |
|---|---|---|---|---|---|
| 1 | 0:00 | The idea: verse is rhythm | A palm leaf; Gītā 1.1's first pāda incised syllable by syllable, glyphs stamping on the score's own laghu/guru tones | Leaf widens, then holds | Last tone |
| 2 | 0:07.5 | The name | 3D pothi fans open around its cord, front leaf incised; "Meru" rises on the left | Slow arc and push-in | Chime |
| 3 | 0:15 | The problem | Headline; RQ1 pilot bars (models read 33–51% of syllable weights); Chandomitra 31% | Bars fill | Chime |
| 4 | 0:22.5 | The answer | Scribe → Piṅgala → fixes, with the loop drawn back | Paths draw, dot travels | Chime |
| 5 | 0:27.5 | 01 Hear | Real capture: incision, rhythm, tap-along scored 8 of 8 | Window swings in, slow push | Chime |
| 6 | 0:37.5 | 02 Compose | Live Gemini 3.5 Flash-Lite run (5 rounds), then the recorded side-by-side: 43 vs 68 of 68 | Window swings in; second from below | Chime |
| 7 | 0:55 | 03 Count | Prastāra, traces, mandākrāntā found at row 18,929 | Window from left | Chime |
| 8 | 1:05 | 04 Meru | Triangle builds, then a 3D mountain of the same numbers | Orbit | Chime |
| 9 | 1:12.5 | 05 Evidence | Claims with status chips | Window from below | Chime |
| 10 | 1:17.5 | Research | Pilot full-fit rates by condition, labelled as early | Bars fill | Chime |
| 11 | 1:27.5 | Montage | Six half-bar cuts from the captures | Push-in per cut | Each half bar |
| 12 | 1:35 | End card | Leaf wordmark, course line, "Meru checks metre only" | Leaf grows | Final chord |

## Honesty

- Every app shot is a real recording. The live run used Gemini 3.5 Flash-Lite through the local proxy on
  2 Dec 2026 and is shown as it ran (5 rounds, no full fit). The side-by-side replays a recorded real run.
- Research numbers come from `bench/results` via `capture/pilot-data.mjs`, and are labelled as pilot numbers.
- The score is synthesised in `capture/score.mjs`; no samples or third-party music.
