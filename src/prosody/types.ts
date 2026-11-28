/** Syllable weight: laghu (light, 1 mātrā) or guru (heavy, 2 mātrās). */
export type Weight = "L" | "G";

/** One slot of a required pattern. "?" is free (either weight), as in the anuṣṭubh templates. */
export type Slot = Weight | "?";

/** Piṅgala's gaṇa letters (HANDOFF §4.3). */
export type GanaLetter =
  "y" | "m" | "t" | "r" | "j" | "bh" | "n" | "s" | "g" | "l";

interface MetreBase {
  id: string;
  /** IAST name, as shown in the UI and in feedback text. */
  name: string;
  nameDeva: string;
  /** Syllables per pāda. */
  syllables: number;
  note?: string;
}

/** A metre with one fixed L/G pattern for every pāda. */
export interface FixedMetre extends MetreBase {
  kind: "fixed";
  pattern: string;
  ganas: GanaLetter[];
  /** Segment lengths between caesuras. Shown, never enforced. */
  yati: number[];
  matra: number;
  prastaraRow: number;
  prastaraSize: number;
}

/** A metre defined by templates: anuṣṭubh, with "odd" for pādas 1 and 3 and "even" for 2 and 4. */
export interface RuleMetre extends MetreBase {
  kind: "rule";
  rule: { odd: string; even: string };
}

export type Metre = FixedMetre | RuleMetre;

export interface Syllable {
  /** Display text, for example "kaś". Matching uses weights only. */
  text: string;
  /** 0-based position in the pāda. */
  index: number;
  /** Weight used for matching: the pāda-final syllable always counts as guru. */
  weight: Weight;
  /** Weight of the syllable on its own, before the pāda-final rule. */
  naturalWeight: Weight;
  /** True for the last syllable of the pāda (shown with a "pāda-end" marker). */
  padaFinal: boolean;
}
