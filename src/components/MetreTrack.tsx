import { useId, useRef, useState, type KeyboardEvent } from "react";
import {
  alignmentPath,
  type Slot,
  type Syllable,
  type Weight,
} from "../prosody";
import { yatiBreaks } from "./verse";
import "./MetreTrack.css";

interface MetreTrackProps {
  /** Names the pāda for assistive technology, e.g. "Pāda 1". */
  label: string;
  syllables: readonly Syllable[];
  /** Required pattern. When given, the track compares: required row above, found row below. */
  required?: string;
  /** Segment lengths between caesuras, as in metres.json. Shown as gaps, never enforced. */
  yati?: readonly number[];
  /** Per-syllable display state for the signature moments (incision, playhead, tap results). */
  states?: readonly (SyllableVisual | undefined)[];
  /** During the corrector's scan: how many syllables the playhead has passed. Undefined when not scanning. */
  scanProgress?: number;
}

export interface SyllableVisual {
  /** groove: incised only; cut: incised by the stylus, glyph stamped; inked: rubbed with lampblack (default). */
  ink?: "groove" | "cut" | "inked";
  /** The syllable being sounded or tapped (Indian-yellow playhead). */
  sounding?: boolean;
  /** Result of the visitor's tap for this syllable. */
  tap?: "hit" | "miss";
}

type Cell =
  | {
      kind: "syllable";
      syllable: Syllable;
      /** Required slot facing this syllable; undefined for an extra syllable or when not comparing. */
      slot?: Slot;
      /** The weight the slot needs, when the syllable has the wrong one. */
      need?: Weight;
      extra: boolean;
      /** Index in the required pattern, for caesura gaps. */
      position: number;
    }
  | { kind: "ghost"; slot: Slot; position: number; before: number };

const GLYPH: Readonly<Record<Weight, string>> = { L: "।", G: "ऽ" };
const NAME: Readonly<Record<Weight, string>> = { L: "laghu", G: "guru" };

/**
 * A pāda with the weight of each syllable (HANDOFF §5.4). It is a one-row grid: one tab stop, with ←/→, Home and
 * End moving between cells, each announced in full ("syllable 11, a, laghu, should be guru"). When a pāda has the
 * wrong length, the columns are aligned: a ghost slot stands where a syllable is missing, and an extra syllable is
 * struck through.
 */
export function MetreTrack({
  label,
  syllables,
  required,
  yati,
  states,
  scanProgress,
}: MetreTrackProps) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  const descriptionId = useId();

  const comparing = required !== undefined;
  const found = syllables.map((s) => s.weight).join("");
  const cells = buildCells(syllables, required);
  const breaks = yatiBreaks(yati);
  const scanning = scanProgress !== undefined;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = cells.length - 1;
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
    event.stopPropagation(); // arrows here move between syllables, not between rounds
    setActive(next);
    refs.current[next]?.focus();
  }

  return (
    <div className={`track${comparing ? " track--compare" : ""}`}>
      <p id={descriptionId} className="visually-hidden">
        {comparing ? `Required ${spaced(required)}. ` : ""}
        Found {spaced(found)}.
      </p>
      <div
        role="grid"
        aria-label={label}
        aria-describedby={descriptionId}
        aria-readonly="true"
        tabIndex={-1}
        className="track__grid"
        onKeyDown={onKeyDown}
      >
        <div role="row" className="track__syllables">
          {cells.map((cell, i) => {
            const ref = (el: HTMLDivElement | null) => {
              refs.current[i] = el;
            };
            const shared = {
              role: "gridcell",
              ref,
              tabIndex: i === active ? 0 : -1,
              onFocus: () => setActive(i),
              "data-yati": breaks.has(cell.position) || undefined,
            } as const;

            if (cell.kind === "ghost") {
              const unscanned = scanning && scanProgress < cell.before;
              return (
                <div
                  key={`ghost-${cell.position}`}
                  {...shared}
                  className="syl syl--ghost"
                  data-unscanned={unscanned || undefined}
                  aria-label={`missing syllable at position ${cell.position + 1}, needs ${
                    cell.slot === "?" ? "either weight" : NAME[cell.slot]
                  }`}
                >
                  <Mark slot={cell.slot} kind="required" />
                  <span className="ghost-slot" aria-hidden="true" />
                  <MarkSpacer />
                </div>
              );
            }

            const { syllable } = cell;
            const index = syllable.index;
            const state = states?.[index];
            const mismatch = cell.need !== undefined;
            const unscanned = scanning && index >= scanProgress;
            const sounding =
              state?.sounding || (scanning && index === scanProgress - 1);
            return (
              <div
                key={`syl-${index}`}
                {...shared}
                className={`syl${cell.extra ? " syl--extra" : ""}`}
                data-weight={syllable.weight}
                data-mismatch={mismatch || cell.extra || undefined}
                data-pada-end={syllable.padaFinal || undefined}
                data-ink={state?.ink}
                data-sounding={sounding || undefined}
                data-tap={state?.tap}
                data-unscanned={unscanned || undefined}
                aria-label={describe(syllable, cell, state?.tap)}
              >
                {comparing ? (
                  cell.slot !== undefined ? (
                    <Mark slot={cell.slot} kind="required" />
                  ) : (
                    <MarkSpacer />
                  )
                ) : (
                  <Mark slot={syllable.weight} kind="found" />
                )}
                <span className="syl__text" aria-hidden="true">
                  {syllable.text}
                </span>
                {comparing ? (
                  <Mark slot={syllable.weight} kind="found" />
                ) : null}
                {state?.tap ? <TapMark result={state.tap} /> : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function buildCells(syllables: readonly Syllable[], required?: string): Cell[] {
  if (required === undefined) {
    return syllables.map((syllable, i) => ({
      kind: "syllable",
      syllable,
      extra: false,
      position: i,
    }));
  }
  const found = syllables.map((s) => s.weight).join("");
  return alignmentPath(required, found).map((step): Cell => {
    const slot = required[step.required] as Slot;
    switch (step.op) {
      case "add":
        return {
          kind: "ghost",
          slot,
          position: step.required,
          before: step.found,
        };
      case "remove":
        return {
          kind: "syllable",
          syllable: syllables[step.found],
          extra: true,
          position: step.required,
        };
      default:
        return {
          kind: "syllable",
          syllable: syllables[step.found],
          slot,
          need: step.op === "sub" && slot !== "?" ? slot : undefined,
          extra: false,
          position: step.required,
        };
    }
  });
}

function Mark({ slot, kind }: { slot: Slot; kind: "required" | "found" }) {
  return (
    <span className={`mark mark--${kind}`} data-slot={slot} aria-hidden="true">
      <span className="mark__glyph">{slot === "?" ? "·" : GLYPH[slot]}</span>
      <span className="mark__bar" />
    </span>
  );
}

/** Keeps rows aligned where a cell has no mark. */
function MarkSpacer() {
  return (
    <span className="mark mark--spacer" aria-hidden="true">
      <span className="mark__glyph" />
      <span className="mark__bar" />
    </span>
  );
}

/** Drawn tick or cross for a tap result (an authored icon, not a font glyph). */
function TapMark({ result }: { result: "hit" | "miss" }) {
  return (
    <svg
      className={`tapmark tapmark--${result}`}
      viewBox="0 0 12 12"
      aria-hidden="true"
      focusable="false"
    >
      {result === "hit" ? (
        <path d="M2.2 6.4 4.9 9 9.8 3" />
      ) : (
        <path d="M3 3l6 6M9 3 3 9" />
      )}
    </svg>
  );
}

function describe(
  syllable: Syllable,
  cell: Extract<Cell, { kind: "syllable" }>,
  tap?: "hit" | "miss",
): string {
  const parts = [
    `syllable ${syllable.index + 1}`,
    syllable.text,
    NAME[syllable.naturalWeight],
  ];
  if (cell.need) parts.push(`should be ${NAME[cell.need]}`);
  if (cell.extra) parts.push("extra syllable, remove it");
  if (syllable.padaFinal) parts.push("pāda end, counts as guru");
  if (tap) parts.push(tap === "hit" ? "your tap matched" : "your tap missed");
  return parts.join(", ");
}

function spaced(pattern: string): string {
  return [...pattern].join(" ");
}
