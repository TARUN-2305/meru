// Dev route /glyphs: the font check of HANDOFF §5.3, plus leaf specimens for visual review.
import { useEffect, useState } from "react";
import { METRES, metreById } from "../data";
import {
  FACES,
  GLYPH_STRING,
  cssFont,
  glyphsOf,
  missingGlyphs,
} from "../design/glyphCheck";
import { requiredPattern, syllabify } from "../prosody";
import { Leaf } from "./Leaf";
import { verseSizeFor } from "./verse";
import { MetreTrack } from "./MetreTrack";

type Result = { label: string; missing: string[] };

export default function GlyphCheck() {
  const [results, setResults] = useState<Result[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const glyphs = glyphsOf(GLYPH_STRING);
    const context = document.createElement("canvas").getContext("2d");
    if (!context) return;
    const measure = (font: string, glyph: string) => {
      context.font = font;
      return context.measureText(glyph).width;
    };
    Promise.all(
      FACES.map((face) => document.fonts.load(cssFont(face, 48), GLYPH_STRING)),
    )
      .then(() => document.fonts.ready)
      .then(() => {
        if (cancelled) return;
        setResults(
          FACES.map((face) => ({
            label: face.label,
            missing: missingGlyphs(face, glyphs, measure),
          })),
        );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const failed = results?.filter((r) => r.missing.length > 0) ?? [];
  const mandakranta = metreById("mandakranta");
  const sardula = metreById("sardulavikridita");

  return (
    <section className="screen" aria-labelledby="screen-title">
      <h1 id="screen-title">Glyph check</h1>

      <output
        data-glyph-check={
          results ? (failed.length ? "fail" : "pass") : "pending"
        }
      >
        {!results
          ? "Checking fonts…"
          : failed.length
            ? `Fallback found: ${failed.map((r) => `${r.label} lacks ${r.missing.join(" ")}`).join("; ")}.`
            : `Every glyph renders in its own face (${FACES.length} faces, ${glyphsOf(GLYPH_STRING).length} glyphs).`}
      </output>

      {FACES.map((face) => (
        <figure key={face.label} className="glyph-row">
          <figcaption className="screen-lead">{face.label}</figcaption>
          <p
            lang="sa-Latn"
            style={{
              fontFamily: `"${face.family}"`,
              fontStyle: face.style ?? "normal",
              fontWeight: face.weight ?? 400,
              fontSize: 36,
            }}
          >
            {GLYPH_STRING}
          </p>
        </figure>
      ))}

      <h2>Leaf specimens</h2>
      <Leaf
        label="Meghadūta 1.1 with one wrong syllable"
        caption="Compare: one mismatch, yati gaps"
        verseSize={verseSizeFor(17)}
      >
        <MetreTrack
          label="Pāda 1"
          syllables={syllabify("kaścit kāntāvirahaguruṇā adhikārāt pramattaḥ")}
          required={requiredPattern(mandakranta, 0)}
          yati={mandakranta.kind === "fixed" ? mandakranta.yati : undefined}
        />
      </Leaf>
      <Leaf
        label="Meghadūta 1.1 missing a syllable"
        caption="Compare: one syllable missing"
        verseSize={verseSizeFor(17)}
      >
        <MetreTrack
          label="Pāda 1"
          syllables={syllabify("kaścit kāntāvirahaguruṇā dhikārāt pramattaḥ")}
          required={requiredPattern(mandakranta, 0)}
        />
      </Leaf>
      <Leaf
        label="A śārdūlavikrīḍita pāda"
        caption={`Longest fitted metre in the data (${sardula.syllables} syllables)`}
        verseSize={verseSizeFor(19)}
      >
        <MetreTrack
          label="Pāda 1"
          syllables={syllabify(
            "vidyā nāma narasya rūpamadhikaṃ pracchannaguptaṃ dhanam",
          )}
          required={requiredPattern(sardula, 0)}
          yati={sardula.kind === "fixed" ? sardula.yati : undefined}
        />
      </Leaf>
      <p className="screen-lead">{METRES.length} metres in the data.</p>
    </section>
  );
}
