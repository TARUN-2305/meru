// Dev route /glyphs (HANDOFF §5.3). S2 self-hosts the two faces and adds a fallback check; until then the
// browser's fallback fonts render these lines.

export const GLYPHS = "Piṅgala ṛ ṝ ḷ ṣ ṭ ḍ ṇ ḥ ṃ ā ī ū ś ñ । ऽ";

const FACES = [
  {
    label: "Tiro Devanagari Sanskrit",
    family: "'Tiro Devanagari Sanskrit', serif",
  },
  { label: "Noto Sans", family: "'Noto Sans', sans-serif" },
];

export default function GlyphCheck() {
  return (
    <section aria-labelledby="screen-title">
      <h1 id="screen-title">Glyph check</h1>
      <p>
        Every line must render in its own face, with no glyph falling back to
        another font.
      </p>
      {FACES.map((face) => (
        <figure key={face.label}>
          <figcaption>{face.label}</figcaption>
          <p lang="sa-Latn" style={{ fontFamily: face.family, fontSize: 36 }}>
            {GLYPHS}
          </p>
        </figure>
      ))}
    </section>
  );
}
