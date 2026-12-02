import {
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import type { RoundResult } from "../agent/loop";
import { fixesText } from "./verse";
import "./Pothi.css";

interface PothiProps {
  /** Names the tab list, e.g. "Rounds of LLM + Piṅgala". */
  label: string;
  rounds: readonly RoundResult[];
  active: number;
  onSelect: (index: number) => void;
  /** Unique prefix for tab and panel ids. */
  idPrefix: string;
  /** The front leaf: the active round. */
  children: ReactNode;
}

/**
 * The bundle of rounds (HANDOFF §5.4). The active round is the front leaf; each earlier round is a tab that shows only
 * its vermilion marks. ←/→, Home and End move between rounds; the leaf turns forward as it changes (PLAN §3).
 */
export function Pothi({
  label,
  rounds,
  active,
  onSelect,
  idPrefix,
  children,
}: PothiProps) {
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = rounds.length - 1;
    const next =
      event.key === "ArrowRight"
        ? Math.min(active + 1, last)
        : event.key === "ArrowLeft"
          ? Math.max(active - 1, 0)
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    onSelect(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className="pothi">
      <div
        role="tabpanel"
        id={`${idPrefix}-panel`}
        aria-labelledby={
          rounds.length > 0 ? `${idPrefix}-tab-${active}` : undefined
        }
        className="pothi__panel"
      >
        {children}
      </div>
      {rounds.length > 1 ? (
        <div
          role="tablist"
          tabIndex={-1}
          aria-label={label}
          className="pothi__tabs"
          onKeyDown={onKeyDown}
        >
          {rounds.map((round, i) => (
            <button
              key={round.round}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${idPrefix}-tab-${i}`}
              aria-selected={i === active}
              aria-controls={`${idPrefix}-panel`}
              tabIndex={i === active ? 0 : -1}
              className="pothi__tab"
              onClick={() => onSelect(i)}
            >
              <span className="pothi__tab-title">Round {round.round}</span>
              <MiniLeaf round={round} />
              <span className="pothi__tab-meta">{fixesText(round.fixes)}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Earlier leaves peeking out behind the front one, 6 px each. Goes in the Leaf's overlay. */
export function PothiEdges({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: Math.min(count, 4) }, (_, i) => (
        <span
          key={i}
          className="leaf__edge"
          style={{ "--k": i + 1 } as CSSProperties}
          aria-hidden="true"
        />
      ))}
    </>
  );
}

/** A small leaf with only the round's vermilion marks: where Piṅgala asked for a fix. */
function MiniLeaf({ round }: { round: RoundResult }) {
  const rows = round.feedback.padas;
  return (
    <svg
      className="mini-leaf"
      viewBox="0 0 100 26"
      aria-hidden="true"
      focusable="false"
    >
      <rect
        x="0.5"
        y="0.5"
        width="99"
        height="25"
        rx="7"
        className="mini-leaf__body"
      />
      {rows.map((pada, p) => {
        const length = Math.max(pada.required.length, 1);
        const y = 5 + p * 5.4;
        return pada.issues.map((issue, k) => {
          if (issue.type === "input") {
            return (
              <line
                key={k}
                x1="10"
                x2="90"
                y1={y}
                y2={y}
                className="mini-leaf__mark"
              />
            );
          }
          const at = issue.type === "weight" ? issue.index : issue.at;
          const x = 10 + (80 * (at + 0.5)) / length;
          return (
            <circle key={k} cx={x} cy={y} r="1.7" className="mini-leaf__mark" />
          );
        });
      })}
    </svg>
  );
}
