// Public API of the prosody core. Pure TypeScript: no React, no I/O (CLAUDE.md rule 1).
export * from "./types";
export {
  LONG_VOWELS,
  ProsodyInputError,
  normalizeIast,
  tokenize,
  type Token,
  type TokenKind,
} from "./tokenize";
export { scan, syllabify } from "./syllabify";
export { GANAS, ganasToPattern, matraOf, patternToGanas } from "./gana";
export {
  matchPada,
  matchPattern,
  requiredPattern,
  type PatternMatch,
} from "./match";
export {
  HINTS,
  alignPatterns,
  alignmentPath,
  fittingSyllables,
  padaFeedback,
  verseFeedback,
  type AlignStep,
  type Alignment,
  type FeedbackLevel,
  type InputIssue,
  type Issue,
  type LengthIssue,
  type PadaFeedback,
  type VerseFeedback,
  type WeightIssue,
} from "./feedback";
export {
  binaryValue,
  matraCount,
  matraPatterns,
  meru,
  nashta,
  prastara,
  uddishta,
} from "./pratyaya";
