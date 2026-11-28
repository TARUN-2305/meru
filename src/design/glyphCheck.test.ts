import { describe, expect, it } from "vitest";
import {
  FACES,
  GLYPH_STRING,
  cssFont,
  glyphsOf,
  missingGlyphs,
} from "./glyphCheck";

describe("glyphsOf", () => {
  it("lists the distinct characters of the HANDOFF §5.3 string", () => {
    const glyphs = glyphsOf(GLYPH_STRING);
    expect(glyphs).toContain("ṅ");
    expect(glyphs).toContain("ऽ");
    expect(glyphs).not.toContain(" ");
    expect(glyphs.filter((g) => g === "a")).toHaveLength(1);
  });
});

describe("missingGlyphs", () => {
  const face = FACES[0];
  // Fake renderer: the face covers everything except "ḷ"; fallbacks have unlike widths.
  const measure = (font: string, glyph: string) => {
    const faceCovers = font.includes(`"${face.family}"`) && glyph !== "ḷ";
    if (faceCovers) return 30;
    return font.includes("monospace") ? 29 : 24;
  };

  it("finds exactly the glyphs the face lacks", () => {
    expect(missingGlyphs(face, ["a", "ḷ", "ऽ"], measure)).toEqual(["ḷ"]);
  });

  it("builds a full CSS font shorthand", () => {
    expect(cssFont(FACES[1], 48, "serif")).toBe(
      'italic 400 48px "Tiro Devanagari Sanskrit", serif',
    );
  });
});
