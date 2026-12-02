import type { Weight } from "../prosody";

const GLYPH: Readonly<Record<Weight, string>> = { L: "।", G: "ऽ" };

/** An L/G pattern as weight glyphs (। laghu, ऽ guru), read out as letters for screen readers. */
export function PatternGlyphs({
  pattern,
  className,
}: {
  pattern: string;
  className?: string;
}) {
  const weights = [...pattern] as Weight[];
  return (
    <span className={`pattern-glyphs${className ? ` ${className}` : ""}`}>
      <span aria-hidden="true">
        {weights.map((w) => GLYPH[w] ?? w).join(" ")}
      </span>
      <span className="visually-hidden">{weights.join(" ") || "empty"}</span>
    </span>
  );
}
