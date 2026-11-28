// Typed access to the verified data files. Never edit the JSON by hand (CLAUDE.md rule 2).
import type { Metre } from "../prosody/types";
import metresFile from "./metres.json";
import versesFile from "./verses.json";

export interface Verse {
  id: string;
  /** A metre id from metres.json. */
  metre: string;
  source: string;
  padas: string[];
  /** Stored L/G pattern of each pāda. */
  scan: string[];
  verified: boolean;
}

export const METRES = metresFile.metres as Metre[];
export const VERSES = versesFile.verses as Verse[];

export function metreById(id: string): Metre {
  const metre = METRES.find((m) => m.id === id);
  if (!metre) throw new RangeError(`Unknown metre "${id}"`);
  return metre;
}
