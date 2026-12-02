// Meru's pigments and type (DESIGN.md), plus the video's timing grid.
import "@fontsource/tiro-devanagari-sanskrit/latin-400.css";
import "@fontsource/tiro-devanagari-sanskrit/latin-ext-400.css";
import "@fontsource/tiro-devanagari-sanskrit/devanagari-400.css";
import "@fontsource/tiro-devanagari-sanskrit/latin-400-italic.css";
import "@fontsource/noto-sans/latin-400.css";
import "@fontsource/noto-sans/latin-ext-400.css";
import "@fontsource/noto-sans/latin-600.css";
import "@fontsource/noto-sans/latin-ext-600.css";
import "@fontsource/noto-sans/devanagari-400.css";

export const C = {
  nila: "#1E2445",
  nilaRaised: "#2B335C",
  patra: "#EFE6CC",
  patraMuted: "#B8B3C9",
  tala: "#E4CF96",
  talaEdge: "#B9975A",
  kajal: "#221E1A",
  hingula: "#C8412B",
  hingulaInk: "#9A2B18",
  haritala: "#E8A93A",
  laksha: "#7C2D3A",
} as const;

export const VERSE = "'Tiro Devanagari Sanskrit', serif";
export const UI = "'Noto Sans', system-ui, sans-serif";

export const FPS = 30;
export const BPM = 96;
/** One 4/4 bar at 96 BPM, in frames (2.5 s). */
export const BAR = 75;
export const s = (seconds: number) => Math.round(seconds * FPS);

/** Section cuts in seconds; the score (capture/score.mjs) puts a chime on each. */
export const CUTS = {
  cold: 0,
  hero: 7.5,
  problem: 15,
  loop: 22.5,
  hear: 27.5,
  compose: 37.5,
  count: 55,
  meru: 65,
  evidence: 72.5,
  research: 77.5,
  montage: 87.5,
  end: 95,
  total: 100,
} as const;
