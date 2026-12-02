# YouTube upload kit

Files: `../out/meru-launch.mp4` (render it with `npm run render` if missing; it is also attached to the GitHub
release), `thumbnail.png` (1280 × 720), `captions.en.srt` (the on-screen text, for accessibility).

## Title (under 100 characters)

Meru: an LLM writes Sanskrit verse, Piṅgala's rules check every syllable

Shorter alternative: Meru · AI Sanskrit poetry, checked by Piṅgala's prosody

## Description

Paste everything between the lines. Replace the repository line if the repo stays private.

---
Meru pairs a large language model with Piṅgala's rules of Sanskrit prosody. The model drafts a verse in a chosen
metre; a deterministic checker scans every syllable as light (laghu) or heavy (guru), marks each one that doesn't
fit, and sends exact fixes back until the verse fits or the rounds run out.

Everything in the app shots is a real recording of the app, including a live run with Gemini 3.5 Flash-Lite
(2 December 2026) shown as it happened.

What's inside
• Hear: a stylus incises a verse, you hear its rhythm and tap it back
• Compose: LLM alone vs LLM + Piṅgala, round by round, with the exact feedback the model receives
• Count: Piṅgala's procedures (prastāra, uddiṣṭa, naṣṭa); mandākrāntā is row 18,929 of 131,072
• Meru: the triangle that counts patterns, and the beat-count that gives 1, 2, 3, 5, 8, 13
• Evidence: every historical claim with its source and status

Chapters
0:00 Every verse is a rhythm
0:15 The problem: models can't count syllables
0:27 Hear
0:37 Compose: a live run and side by side
0:55 Count
1:05 Meru and the evidence
1:17 Built for research
1:27 Recap

Research notes (early pilot, not final results)
• Models given the weight rules read 33–51% of syllable weights correctly in 8 verified verses each.
• Across 185 pilot runs, a single draft fully fit 8% of the time; with five calls, best-of-5 resampling reached
16% and checker feedback 16–22%. The full study tests whether feedback beats resampling.
• GPT-4o's anuṣṭubh was fully metrical 31% of the time in the Chandomitra benchmark (one example in the prompt).

Meru checks metre only. Grammar and meaning are not verified, and AI translations are not checked by a Sanskritist.
Piṅgala described an enumeration procedure; reading it as binary numbers is a modern equivalence.

A project for HS271TA (Indian Knowledge Systems), RV College of Engineering.
Code: https://github.com/TARUN-2305/meru

Music: original, synthesised in code for this video. Fonts: Tiro Devanagari Sanskrit and Noto Sans (SIL Open Font
License).

#Sanskrit #IndianKnowledgeSystems #AI
---

## Tags

Sanskrit, Sanskrit prosody, chandas, Pingala, Piṅgala, Chandaḥśāstra, metre, meter, anushtubh, mandakranta,
laghu guru, prastara, Meru prastara, Indian Knowledge Systems, IKS, LLM, large language model, AI poetry,
Gemini, verifier feedback, RV College of Engineering

## Settings

- Category: Education
- Audience: No, it's not made for kids
- Language: English; caption language English (upload `captions.en.srt` under Subtitles)
- Altered or synthetic content: No. The app footage is real screen recording; the 3D shots and graphics are
  animation, not realistic people or events.
- Visibility: Unlisted first, check it, then Public
- Thumbnail: `thumbnail.png`
- License: Standard YouTube License (the score and graphics are your own)

## Checks before publishing

- Watch it once on a phone: the app text in the window shots is small; the callouts carry the meaning.
- If the GitHub repo stays private, remove the "Code:" line or make the repo public first.
- Ask a Sanskrit reader to look at the glosses that appear on screen (they are labelled as unchecked AI
  translations, but a reader may still spot problems).
