// Typed access to evidence.json: every historical claim the UI shows (CLAUDE.md rule 4).
import evidenceFile from "./evidence.json";

export type EvidenceStatus = "documented" | "commentator" | "modern";

export interface Claim {
  id: string;
  text: string;
  status: EvidenceStatus;
  sources: string[];
}

export const CLAIMS = evidenceFile.claims as Claim[];

export const STATUS_LABEL: Readonly<Record<EvidenceStatus, string>> = {
  documented: "Documented",
  commentator: "Commentator's reading",
  modern: "Modern equivalence",
};

export function claimById(id: string): Claim {
  const claim = CLAIMS.find((c) => c.id === id);
  if (!claim) throw new RangeError(`Unknown claim "${id}"`);
  return claim;
}
