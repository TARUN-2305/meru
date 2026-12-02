import { StatusChip } from "../components/EvidenceNote";
import { CLAIMS, type EvidenceStatus } from "../data/evidence";
import "../components/EvidenceNote.css";

const ORDER: EvidenceStatus[] = ["documented", "commentator", "modern"];

const MEANING: Readonly<Record<EvidenceStatus, string>> = {
  documented: "Stated in the cited text.",
  commentator: "A later commentator's reading, which scholars may dispute.",
  modern:
    "A modern interpretation or equivalence, not a claim about what the old authors knew.",
};

export default function Evidence() {
  return (
    <section className="screen evidence" aria-labelledby="screen-title">
      <h1 id="screen-title">Evidence</h1>
      <p className="screen-lead">
        Every historical claim in Meru, with its status and its sources. Meru
        checks metre only: grammar and meaning of AI verses are not verified.
      </p>
      <dl className="evidence-key">
        {ORDER.map((status) => (
          <div key={status}>
            <dt>
              <StatusChip status={status} />
            </dt>
            <dd>{MEANING[status]}</dd>
          </div>
        ))}
      </dl>
      <ul className="evidence-list">
        {CLAIMS.map((claim) => (
          <li key={claim.id} className="evidence-note">
            <StatusChip status={claim.status} />
            <p>{claim.text}</p>
            <p className="evidence-note__sources">
              {claim.sources.map((url, i) => (
                <span key={url}>
                  {i > 0 ? " · " : null}
                  <a href={url} target="_blank" rel="noreferrer">
                    {new URL(url).hostname}
                    <span className="visually-hidden">
                      {" "}
                      (opens in a new tab)
                    </span>
                  </a>
                </span>
              ))}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
