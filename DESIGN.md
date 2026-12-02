# Design: the scribe and the corrector

Source of truth: `docs/HANDOFF.md` §5, with the four exceptions approved in `docs/PLAN.md` §3. Tokens live in
`src/design/tokens.css`; this file explains them.

## World
South Indian manuscripts were incised on palm leaf with a stylus, then rubbed with lampblack and oil so the letters
showed. Meru stages its AI loop as that workshop: **the LLM is the scribe** (lampblack on a leaf) and **Piṅgala is the
corrector** (vermilion marks). Each revision round is a new leaf in a bound bundle, a pothi. The page is indigo, the
most common blue of Indian painting and dyeing. **Spend boldness in one place: the leaf.** Everything around it stays
quiet.

Scene: a projector in a lit classroom first, then laptops and phones. A dark indigo ground keeps the pale leaf the
brightest object in the room.

## Colour
Only these pigments. No other colours; tints of them (via `color-mix`) for selection and scrollbar only.

| Token | Hex | Pigment | Job |
| --- | --- | --- | --- |
| `--nila` | `#1E2445` | indigo | page ground |
| `--nila-raised` | `#2B335C` | lighter indigo | controls, drawers |
| `--patra` | `#EFE6CC` | leaf-pale | text on indigo |
| `--patra-muted` | `#B8B3C9` | — | secondary text on indigo |
| `--tala` | `#E4CF96` | palm leaf | leaf surface |
| `--tala-edge` | `#B9975A` | dried leaf edge | leaf border, string holes, scroll thumb |
| `--kajal` | `#221E1A` | lampblack | text and marks on the leaf |
| `--hingula` | `#C8412B` | vermilion | mismatch rings and strokes (never text) |
| `--hingula-ink` | `#9A2B18` | deep vermilion | error text on the leaf |
| `--haritala` | `#E8A93A` | Indian yellow | playhead, sounding syllable, focus ring |
| `--laksha` | `#7C2D3A` | lac | required-pattern row, locked pāda marker |

No gradients, except the leaf's fibre texture (part of the leaf object) and the approved lamplight pool behind the
leaf in signature moments. No drop shadows except the leaf's:
`0 1px 0 rgba(255,255,255,.25) inset, 0 6px 18px rgba(0,0,0,.35)`.

## Type
- **Tiro Devanagari Sanskrit** (OFL, Regular and Italic): verse in IAST and Devanagari, screen headings, large numbers.
- **Noto Sans** (OFL, 400 and 600): all UI text, including the Devanagari subset for ।/ऽ in UI copy.
- Scale (px): 12 · 14 · 16 · 18 · 21 · 24 · 36 · 48 · 60. Body 16/1.55. Verse on the leaf 24–36 by syllable count,
  line height 1.9 to leave room for marks; never below 20 px, even at 360 px wide.
- Sentence case everywhere. No all-caps, no monospace, no letter-spaced eyebrows or kickers.

## The leaf
A horizontal strip with fully rounded ends in `--tala`, a 1 px `--tala-edge` border, and the leaf shadow. Two or three
lengthwise fibre lines at 2–4 % opacity. Two string holes: `--nila` showing through, ringed in `--tala-edge`. The holes
sit in the end margins, clear of the text, so no syllable ever collides with one at any width (HANDOFF's "about 1/6
and 5/6" moved outward for that reason). Text on the leaf is incised: `--kajal` with
`text-shadow: 0 1px 0 rgba(255,255,255,.35)`. When a verse is wider than the screen, the leaf scrolls inside its frame.

Phones (≤ 30 rem): pādas stack one per line, the verse drops to 70 % (never below 20 px), and the end margins narrow,
so a four-pāda anuṣṭubh arrives whole at 360 px. Long metres (11+ syllables) still scroll inside the frame. This
departs from HANDOFF §5.7, which scrolled every leaf: reading the whole verse at once matters more on a phone.

## The metre track
- Weight glyphs centred on each syllable: `।` laghu, `ऽ` guru.
- Single row: glyphs above the text. Comparing: **required** above in `--laksha`, **found** below in `--kajal`.
- Each glyph stands on a duration bar, laghu half the width of guru (1:2), so the rhythm shows before anyone reads a
  glyph.
- Mismatch: a `--hingula` ring around the found glyph and a short `--hingula` stroke under the syllable.
- Pāda end: a thin barline after the last syllable; its glyph is the rule's guru, and its label says so.
- Yati: a 0.6 em gap at each caesura, never a symbol.
- Daṇḍa punctuation is never drawn on the leaf, because `।` means laghu here.

## Interaction and accessibility
- Each syllable is focusable, with a label such as "syllable 11, a, laghu, should be guru". One tab stop per pāda;
  ←/→, Home and End move between syllables. The pattern is also given as text for screen readers.
- Focus: 2 px `--haritala` outline, 3 px offset, on indigo. On the leaf, yellow is only 1.3:1 against `--tala`, so a
  focused syllable gets a 2 px `--kajal` outline over a `--haritala` fill instead. Selection, caret and scrollbars are
  themed from the tokens.
- Wrong length: the columns align by Levenshtein alignment. A dashed vermilion ghost slot stands where a syllable is
  missing (with the required glyph above it), and an extra syllable is struck through in vermilion.
- Layout works at 360 px; content is left-aligned and the leaf is centred as an object.

## Motion
One signature moment per screen (PLAN §3), exponential ease-out, and a reduced-motion version that shows the end state
at once. Audio never autoplays.

**Hear: incision.** Each syllable has an ink state: `groove` (kajal 20 %, glyph hidden), `cut` (kajal 46 %, glyph
stamps in from 1.5× scale), `inked` (full kajal). A drawn iron stylus (eḻuttāṇi, kajal shaft, Indian-yellow point)
travels syllable by syllable, then a blurred kajal wash sweeps the leaf left to right while each syllable darkens with
a delay proportional to its position. The lamplight pool glows behind the leaf only during the moment. On first load
it runs silently at 45 ms a syllable; on Play it runs at reciting tempo (laghu 260 ms, guru 520 ms) on the audio
clock, so sound and stylus stay in step. Reduced motion: no stylus, wash or lamplight, every syllable inked, and the
Indian-yellow playhead alone marks the sounding syllable.

**Compose: the corrector's pass.** When a draft arrives, an Indian-yellow playhead runs along each newly written pāda
at the metre's tempo (laghu 180 ms, guru 360 ms), all pādas at once, with a tone per syllable for the first. Found
glyphs and vermilion marks stamp in as it passes. Locked pādas carry a lac diamond and are not re-scanned. Rounds
stack as a pothi: earlier leaves sit 6 px lower each behind the front leaf, and a row of tabs shows each round's
vermilion marks on a small leaf. The front leaf turns in on a short rotateX (380 ms). Side by side, two fit meters
race, the corrected one in `--tala`. Reduced motion: no sweep, no turn; marks appear at once and no tones play.
