# Meru as research: verifier-guided repair of Sanskrit metre

Prepared 28 Nov 2026. This proposes a small, honest research contribution built on the Meru app. Every claim about
prior work below was checked against the paper itself on this date, unless it is marked *not read*.

Working title: **Generate, scan, repair: verifier-guided revision of Sanskrit quantitative metre with LLMs**

---

## 1. The gap in one paragraph

Two recent papers attack Sanskrit metrical generation, and both work **inside decoding**: they block tokens that would
break the metre. Both cover **only anuṣṭubh** (8 syllables per pāda), and both need **open-weight models** whose
logits they can edit. Separately, one paper shows that a **generate → check → feedback → revise** loop helps LLMs
meet *English syllable counts*, but it does not handle quantitative (light/heavy) metre. Nobody has measured, for
Sanskrit, whether a deterministic Piṅgala checker that sends **syllable-level corrections** back to an ordinary API
model can reach full metrical fit across the **long classical metres** (11–21 syllables), what that costs in rounds,
tokens and meaning, or which kinds of weight rule models get wrong. Meru already contains that checker and loop, so
the study is mostly a matter of running it carefully.

---

## 2. Related work (what is already done)

| Work | What it does | What it leaves open for us |
| --- | --- | --- |
| **Chandomitra**, Jagadeeshan et al., EACL 2026 ([ACL Anthology](https://aclanthology.org/2026.eacl-long.24/), [arXiv 2506.00815](https://arxiv.org/abs/2506.00815)) | English sentence → Sanskrit anuṣṭubh. 9,727 Rāmāyaṇa verse pairs. Constrained decoding with NLLB reaches 99.86% full metre; GPT-4o 1-shot reaches 31.24%. Human raters found hard constraints hurt fluency. Uses skrutable for scansion. | Anuṣṭubh only (small Triṣṭubh pilot). No revise loop. Needs logit access, so it cannot run on API models. |
| **Pingala** (a decoding method; same name as our checker, different thing), Jagadeeshan, Singh, Sahith, Krishna, Goyal, 2026 ([arXiv 2603.24413](https://arxiv.org/abs/2603.24413)) | Prosody-aware logits processor plus beam search for anuṣṭubh. Fine-tuned Phi-4 with SLP1 input reaches 95.92% full metre. SLP1 helped **only combined with** the decoder; alone it lowered full fit (31.18% vs 57.42% Devanagari). Lists iterative multi-agent refinement as future work. | Anuṣṭubh only. Fine-tuned open models only. Script effect untested for prompting-only repair. |
| **Refining metrical constraints with feedback**, Agirrezabal & Gonçalo Oliveira, ICCC 2025 ([PDF](https://computationalcreativity.net/iccc25/wp-content/uploads/papers/iccc25-agirrezabal2025refining.pdf)) | English poems with target line and syllable counts. Llama 3.1-8B and Gemma 2-9B revise after feedback from an LLM or from the rule-based Erato tool. Feedback always helped; rule-based feedback beat LLM feedback; fixes sometimes broke rhyme. | Syllable *count* only, not weight. No feedback-granularity ablation. Small open models. |
| **LLMs Got Rhythm?**, Chatzikyriakidis, 2026 ([arXiv 2601.09631](https://arxiv.org/abs/2601.09631)) | Greek rhyme: a phonological verifier returns errors such as stress mismatch; up to 15 retries. On 26 cases, Claude 3.7 went from 3.8% to 73.1% valid. | Rhyme, not metre. Names metrical verification as future work. |
| **Chandojñānam**, Terdalkar & Bhattacharya, 2022 ([arXiv 2209.14924](https://arxiv.org/abs/2209.14924)) | Rule-based metre identification with fuzzy matching and correction suggestions. | Not connected to an LLM. AGPL-3.0, so we use it only as an external reference, never copied into the repo. |
| Self-correction literature: Self-Refine (Madaan et al., NeurIPS 2023); CRITIC (Gou et al., ICLR 2024); "LLMs cannot self-correct reasoning yet" (Huang et al., ICLR 2024) | Models improve with *external* feedback far more reliably than with self-critique. | Motivates an external, exact checker; says nothing about Sanskrit. |
| Piṅgala's procedures: Shah ([PDF](https://sanskrit.uohyd.ac.in/Algorithms_in_Ancient_India/Material/Pingala.pdf)); Singh 1985 ([PDF](https://courses.cs.cornell.edu/cs2110/2017fa/L25-Fibonacci/Singh-so-called-Fibs.pdf)) | History of prastāra, uddiṣṭa, naṣṭa, meru and the mātrā rule. | Source for the teaching side; wording fixed in `src/data/evidence.json`. |

**To read before writing the paper** (found, not yet read): METRICALARGS poetry-task taxonomy (Kranti & Vajjala, 2025,
arXiv 2510.08188); the tokenization and syllable-counting paper cited in HANDOFF §2 ([arXiv 2604.17105](https://arxiv.org/abs/2604.17105));
verifier-guided twelve-tone composition ([arXiv 2607.11334](https://arxiv.org/abs/2607.11334)); skrutable (Neill), to
cross-check our scanner and confirm its licence.

---

## 3. Contributions we can honestly claim

Each is small. Together they make a workshop-sized paper.

1. **An open, tested Piṅgala checker and feedback builder** in TypeScript: scansion, metre matching for 18 metres,
   syllable-indexed repair instructions, and Piṅgala's counting procedures, all driven by published test vectors.
2. **To our knowledge, the first controlled study of verifier-guided repair for Sanskrit metres beyond anuṣṭubh**,
   using API models without fine-tuning or logit access, and controlled against simply sampling more.
3. **A feedback-granularity ablation**: how much detail must the checker send before repair works?
4. **A script ablation for prompting-only repair**: IAST vs SLP1 vs Devanagari, which tests Pingala's SLP1 finding
   in a setting where the decoder is not constrained.
5. **An error taxonomy** of which weight rules LLMs break: long *e/o* written without a macron, conjuncts across word
   boundaries, aspirate digraphs miscounted as two consonants, anusvāra/visarga, and the pāda-end rule.
6. **A released dataset of traces** (every draft, scan, feedback and revision, with model IDs and dates) and the
   interactive teaching tool.

Phrase the claims as "to our knowledge" and "in this setting". Do not claim the generated Sanskrit is good Sanskrit:
the checker verifies metre only.

---

## 4. Research questions

- **RQ1 Scansion.** Can current LLMs *read* metre? Give them verified verses and ask for the L/G pattern. Measure
  per-syllable accuracy and sort the errors by rule. This is cheap, and it explains RQ2.
- **RQ2 Repair.** Does syllable-level checker feedback make models converge to a full fit, and does convergence fall
  with metre length (8 → 21 syllables)? Compare against **best-of-k resampling with the same number of calls**. Without
  that control, any gain could come from extra tries alone.
- **RQ3 Granularity.** Which feedback is enough: pass/fail, the required-versus-found pattern, or syllable-indexed
  fixes with hints?
- **RQ4 Script.** Does writing the prompt and feedback in IAST, SLP1 or Devanagari change fit rate or rounds?
- **RQ5 Cost of form.** How far does meaning drift across repair rounds? Compare an independent Sanskrit→English
  translation (Sarvam Translate) with the topic and with round 1, scored by a fixed LLM judge and checked by a human
  on a sample.
- **RQ6 (optional) Teaching.** Do students who use Count and Meru answer prastāra and uddiṣṭa questions better?
  Small pre/post quiz with consent.

---

## 5. Experimental design

**Conditions** (one run = one topic × metre × model × condition):

| ID | Condition | Calls |
| --- | --- | --- |
| B0 | LLM alone, one draft | 1 |
| B1 | Best-of-k: k independent drafts, keep the best by the checker, no feedback | k |
| F1 | Pass/fail feedback per pāda | ≤ k |
| F2 | Pattern feedback: required vs found L/G rows | ≤ k |
| F3 | Meru feedback: syllable-indexed fixes with hints, locked pādas (HANDOFF §4.4) | ≤ k |

k = 5. Every condition uses the same system prompt, temperature (1.0, set in `bench/models.json`) and response
schema.

**Harness (`bench/`, S5b):** each model runs in its own lane, paced below its free-tier limit. Rate limits, overload,
network errors and slow replies are retried with backoff (20, 60, 180 s) and never count as model calls. A run that
still fails on the provider's side goes to `failures.jsonl` and is retried on the next resume; a run that ends in bad
JSON is the model's own behaviour and is recorded. Results are append-only JSONL in `bench/results/`.

**Models** (three providers, open and closed weights, one Indian-built). These are the IDs current on 28 Nov 2026.
Record the exact ID and date with every run, because providers retire models.

| Provider | Model | Why |
| --- | --- | --- |
| Google | `gemini-3.8-flash` (stable; thinking level `low`) | Strong closed model on a free tier |
| Google | `gemini-3.5-flash-lite` (stable; thinking `low`) | Small and fast; tests whether feedback lifts a weak model |
| Groq | `openai/gpt-oss-120b` | Open weights, strict JSON-schema mode, very fast |
| Groq | `qwen/qwen3.8-27b` (reasoning hidden) | A second open family, strict JSON-schema mode. Replaces `llama-3.3-70b-versatile`, which Groq no longer serves (HTTP 404, 2 Dec 2026) |
| Sarvam | `sarvam-105b` (reasoning off) | Indian-built; Sanskrit is not in its listed languages, which is itself a finding |

Request settings per model live in `worker/models.json`, which the Worker, the trace recorder and `bench/` share.

**Prompt context:** each revision sends the draft request, the latest verse and Piṅgala's feedback on it, not the whole
conversation. Locked pādas are already frozen in the latest verse, and a fixed-size prompt keeps every round inside
free-tier token limits. Full history (about 800 more tokens a round) is a possible ablation.

**Metres** (from `src/data/metres.json`): anuṣṭubh (8, rule), indravajrā (11), vasantatilakā (14), mandākrāntā (17),
śārdūlavikrīḍita (19), sragdharā (21). These cover lengths from 8 to 21 syllables.

**Topics:** ten fixed, neutral English topics (for example "a lamp at dusk", "monsoon over a lake"). Publish the list.
Avoid devotional subjects, so no output can be mistaken for scripture.

**Size:** 5 models × 6 metres × 10 topics × 5 conditions = 1,500 runs, at most about 6,300 calls. Run a pilot first:
2 metres × 5 topics × all models and conditions, 250 runs.

**Metrics:**
- Full fit (all four pādas), pāda fit rate, and syllable weight accuracy
- Rounds to fit, calls, input/output tokens and latency to fit (fit@1…fit@5 curves)
- RQ1: per-syllable scansion accuracy, with a confusion count per weight rule
- RQ5: judge score for topic fidelity and meaning kept from round 1. A Sanskrit reader rates grammaticality for
  about 40 sampled verses, blind to condition.
- Lexical validity: the share of words a Sanskrit morphological analyser recognises (tool to be chosen in S5b). Metre
  fit alone can be gamed with filler syllables (see the S5 observations below).

**Statistics:** paired comparisons on the same topic × metre × model (McNemar for fit/no-fit; Wilcoxon for rounds),
with 95% bootstrap confidence intervals. Do not report a difference without its interval.

**Validity checks:**
- Cross-check our scanner against skrutable (an external tool, used only for the check) on all verified verses and a
  sample of outputs. Report the agreement.
- Anuṣṭubh is checked in its pathyā form only. Vipulā variants are real metre, so report how many anuṣṭubh "misses"
  are vipulā forms, so as not to undercount the models.
- Check for memorised verses: flag outputs that overlap known texts (for example the eight verified verses and Gītā
  1.1) by long n-grams.

**Observations from the S5 runs (2 Dec 2026).** Single runs, recorded in `public/traces/`: anecdotes that shape the
study design, not evidence.
- Gemini 3.5 Flash-Lite with F3 feedback repaired a mandākrāntā verse in four rounds (46, 66, 67, then 68 of 68
  syllables); alone it reached 43 of 68. On anuṣṭubh it fit at the first draft, with or without feedback.
- Sarvam 105B with F3 rose from 43 to 52 of 68 syllables and then stalled for three rounds.
- GPT-OSS 120B copied the feedback's vocabulary into the verse ("laghuḥ guro" as words). In another run it reached a
  full anuṣṭubh fit by padding with filler syllables ("ti dī pyaḥ te"). This is why lexical validity is a metric.
- Sarvam 105B with reasoning on returned the placeholder `"..."` in every JSON field (both `json_schema` and
  `json_object`); with reasoning on and no JSON mode, reasoning used all 4,096 tokens and returned nothing. With
  reasoning off and `json_schema` it writes real verse in about 1 s. Report per-model settings.
- Gemini 3.8 Flash answered once (11 s), then returned HTTP 503 (overloaded) after waits of 34 to 161 s on the same
  day; `minimal` thinking is rejected for it (HTTP 400). The harness must back off on 503 and log failures as data.

---

## 6. Budget and feasibility (free tiers, 28 Nov 2026)

- **Groq:** limits are per organization, not per key. The four Groq keys in `.env` therefore add nothing if they share
  one organization. If they come from separate accounts, rotating them breaks Groq's acceptable-use policy, which
  forbids registering multiple accounts to get past rate limits. Use one key.
- **Gemini:** free-tier limits are per project and shown only in the AI Studio dashboard. Free-tier content may be used
  to improve Google's products, so prompts must never contain personal data.
- **Sarvam:** ₹100 of free credit that never expires; `sarvam-105b` costs ₹10 input and ₹25 output per million tokens
  (introductory price to the end of 2026). The Sarvam share of the experiment costs a few rupees.
- **Groq in practice (2 Dec 2026):** `gpt-oss-120b` hit the free tier's per-minute limit in round 4 or 5 of a loop
  run back to back, even with fixed-size prompts. The adapter waits out one `Retry-After` of up to 8 s; `bench/` must
  also pace calls per model.
- The harness must be **resumable** (append-only JSONL, skip runs already done), respect each model's RPM, back off on
  429, and count reasoning tokens. At free-tier daily token caps, the full grid takes days, not hours. Start the pilot
  as soon as S5 works.

---

## 7. Paper outline (6–8 pages)

1. Introduction: LLMs are fluent but cannot count weight. The third route between free generation and constrained
   decoding is to verify and repair.
2. Background: Sanskrit syllable weight, metres, Piṅgala (short; cite the evidence wording).
3. Related work (Section 2 above).
4. System: checker, feedback builder, loop, locking.
5. Experiments: RQ1–RQ5 setup.
6. Results: fit@k curves by metre length; granularity; script; error taxonomy; meaning drift.
7. Discussion and limitations: metre is not grammar; pathyā-only anuṣṭubh; models change; small human sample.
8. Ethics, data and code release.

**Venues** (check each one's current call for papers before committing):
- ACL Student Research Workshop: designed for student authors.
- ICCC 2027 (computational creativity): the venue of the closest feedback paper.
- LaTeCH-CLfL 2027 (cultural heritage and literature, held at an ACL conference).
- The International Sanskrit Computational Linguistics Symposium, or the computational track of the World Sanskrit
  Conference.
- ICON 2027 (NLP conference held in India).
- Post an arXiv preprint in any case.

---

## 8. Ethics and care

- Label every generated verse as metre-checked only, and every gloss as "AI translation, not checked by a Sanskritist".
- Get one Sanskrit reader's review of `verses.json` and of the sampled outputs, and credit them.
- Collect quiz data from classmates only with consent and without names.
- Never put API keys in traces or the released dataset.
