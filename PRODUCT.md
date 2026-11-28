# Product: Meru

## What it is
An interactive web app for an Indian Knowledge Systems course (HS271TA, RV College of Engineering). An LLM drafts
Sanskrit verse in a chosen metre. Piṅgala's prosody rules, built as a deterministic checker, scan every syllable and
send precise corrections back until the verse fits. Around that loop, the site teaches Piṅgala's counting procedures
(prastāra, uddiṣṭa, naṣṭa, meru), which turn out to be binary counting, Pascal's triangle and the Fibonacci numbers.

## Audience
Engineering students and faculty with no Sanskrit, first seen live in a five-minute class demo on a projector, then
on laptops and phones.

## Demo goal
The class claps a real metre; Meru numbers their rhythm with uddiṣṭa; then "LLM alone" fails the metre while
"LLM + Piṅgala" fixes it live, round by round.

## Screens and their mode
- **Hear** (home, Experience): a verse on a palm leaf; play its rhythm; tap along.
- **Count** (Read): Piṅgala's procedures step by step; where mandākrāntā sits among 131,072 patterns.
- **Meru** (Read): the triangle that counts patterns, and its mātrā (Fibonacci) form.
- **Compose** (Operate): pick a metre and topic; the scribe drafts, the corrector marks, rounds stack as a pothi.
- **Evidence** (Read): every historical claim with its status and sources.

## Truths the product must never break
- Meru checks metre only. It never calls a generated verse grammatical or correct Sanskrit. AI glosses are labelled
  "AI translation, not checked by a Sanskritist".
- Never claim Piṅgala "invented binary". Every historical claim comes from `src/data/evidence.json`, worded as in
  `docs/HANDOFF.md` §8.
- Audio never autoplays. Reduced motion shows end states at once.

## Voice
Plain verbs, sentence case, no hype. Actions say what happens ("Compose verse", "Play rhythm"). Errors say what
happened and what to do.
