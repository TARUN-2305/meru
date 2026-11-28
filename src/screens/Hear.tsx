import { Leaf } from "../components/Leaf";
import { verseSizeFor } from "../components/verse";
import { MetreTrack } from "../components/MetreTrack";
import { VERSES, metreById } from "../data";
import { syllabify } from "../prosody";
import "./Hear.css";

export const HEAR_TITLE =
  "Every Sanskrit verse is a rhythm of light and heavy syllables.";

const VERSE = VERSES.find((v) => v.id === "gita-1-1") ?? VERSES[0];
const METRE = metreById(VERSE.metre);
const PADAS = VERSE.padas.map((pada) => syllabify(pada));

export default function Hear() {
  return (
    <section className="screen" aria-labelledby="screen-title">
      <h1 id="screen-title">{HEAR_TITLE}</h1>

      <Leaf
        label="Bhagavad Gītā 1.1, with the weight of every syllable"
        caption={<>Bhagavad Gītā 1.1 · {METRE.name}</>}
        verseSize={verseSizeFor(2 * METRE.syllables)}
      >
        <div className="verse">
          {PADAS.map((syllables, i) => (
            <MetreTrack key={i} label={`Pāda ${i + 1}`} syllables={syllables} />
          ))}
        </div>
      </Leaf>

      <dl className="legend">
        <div>
          <dt aria-label="laghu glyph">।</dt>
          <dd>
            <strong>laghu</strong>, a light syllable: one beat
          </dd>
        </div>
        <div>
          <dt aria-label="guru glyph">ऽ</dt>
          <dd>
            <strong>guru</strong>, a heavy syllable: two beats
          </dd>
        </div>
        <div>
          <dt aria-label="dashed bar">
            <span className="legend__dash" />
          </dt>
          <dd>the last syllable of a pāda always counts as guru</dd>
        </div>
      </dl>
    </section>
  );
}
