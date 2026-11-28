// Font fallback detection for the /glyphs check (HANDOFF §5.3).
// A glyph is in the face when rendering it as `"Face", <fallback>` gives a different width from `<fallback>` alone,
// for at least one of two unlike fallbacks. A missing glyph renders in the fallback both ways, so the widths match.

export const GLYPH_STRING = "Piṅgala ṛ ṝ ḷ ṣ ṭ ḍ ṇ ḥ ṃ ā ī ū ś ñ । ऽ";

export interface FaceSpec {
  label: string;
  family: string;
  style?: "normal" | "italic";
  weight?: number;
}

export const FACES: readonly FaceSpec[] = [
  { label: "Tiro Devanagari Sanskrit", family: "Tiro Devanagari Sanskrit" },
  {
    label: "Tiro Devanagari Sanskrit italic",
    family: "Tiro Devanagari Sanskrit",
    style: "italic",
  },
  { label: "Noto Sans", family: "Noto Sans" },
  { label: "Noto Sans 600", family: "Noto Sans", weight: 600 },
];

const FALLBACKS = ["monospace", "serif"] as const;

/** The distinct non-space characters to check. */
export function glyphsOf(text: string): string[] {
  return [...new Set([...text].filter((char) => char.trim() !== ""))];
}

export function cssFont(
  face: FaceSpec,
  size: number,
  fallback?: string,
): string {
  const family = fallback
    ? `"${face.family}", ${fallback}`
    : `"${face.family}"`;
  return `${face.style ?? "normal"} ${face.weight ?? 400} ${size}px ${family}`;
}

/** Returns the glyphs that fall back. `measure(font, glyph)` returns a rendered width. */
export function missingGlyphs(
  face: FaceSpec,
  glyphs: readonly string[],
  measure: (font: string, glyph: string) => number,
  size = 48,
): string[] {
  return glyphs.filter((glyph) =>
    FALLBACKS.every((fallback) => {
      const withFace = measure(cssFont(face, size, fallback), glyph);
      const alone = measure(
        `${face.style ?? "normal"} ${face.weight ?? 400} ${size}px ${fallback}`,
        glyph,
      );
      return Math.abs(withFace - alone) < 0.01;
    }),
  );
}
