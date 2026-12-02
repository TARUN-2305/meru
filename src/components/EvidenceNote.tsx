import { STATUS_LABEL, claimById, type Claim } from "../data/evidence";
import { Link } from "../router/Link";
import "./EvidenceNote.css";

export function StatusChip({ status }: { status: Claim["status"] }) {
  return (
    <span className="status-chip" data-status={status}>
      {STATUS_LABEL[status]}
    </span>
  );
}

/** A historical claim from evidence.json, with its status and sources (HANDOFF §6.5). */
export function EvidenceNote({
  id,
  compact = false,
}: {
  id: string;
  compact?: boolean;
}) {
  const claim = claimById(id);
  return (
    <aside className="evidence-note" aria-label="Historical note">
      <StatusChip status={claim.status} />
      <p>{claim.text}</p>
      <p className="evidence-note__sources">
        {claim.sources.map((url, i) => (
          <span key={url}>
            {i > 0 ? " · " : null}
            <a href={url} target="_blank" rel="noreferrer">
              Source {claim.sources.length > 1 ? i + 1 : ""}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </span>
        ))}
        {compact ? null : (
          <>
            {" · "}
            <Link to="/evidence" markCurrent={false}>
              All evidence
            </Link>
          </>
        )}
      </p>
    </aside>
  );
}
