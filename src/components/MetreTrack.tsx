import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { Slot, Syllable, Weight } from "../prosody";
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
}

export interface SyllableVisual {
  /** groove: incised only; cut: incised by the stylus, glyph stamped; inked: rubbed with lampblack (default). */
  ink?: "groove" | "cut" | "inked";
  /** The syllable being sounded or tapped (Indian-yellow playhead). */
  sounding?: boolean;
  /** Result of the visitor's tap for this syllable. */
  tap?: "hit" | "miss";
}

const GLYPH: Readonly<Record<Weight, string>> = { L: "।", G: "ऽ" };
const NAME: Readonly<Record<Weight, string>> = { L: "laghu", G: "guru" };

/**
 * A pāda with the weight of each syllable (HANDOFF §5.4). It is a one-row grid: one tab stop, with ←/→, Home and
 * End moving between syllables, each announced in full ("syllable 11, a, laghu, should be guru"). The pattern is
 * attached as the grid's description.
 */
export function MetreTrack({
  label,
  syllables,
  required,
  yati,
  states,
}: MetreTrackProps) {
  const [active, setActive] = useState(0);
  const cells = useRef<(HTMLDivElement | null)[]>([]);
  const descriptionId = useId();

  const comparing = required !== undefined;
  const aligned = comparing && required.length === syllables.length;
  const breaks = yatiBreaks(yati);
  const found = syllables.map((s) => s.weight).join("");

  function needAt(i: number): Slot | undefined {
    if (!aligned || i === syllables.length - 1) return undefined;
    const slot = required[i] as Slot;
    return slot === "?" ? undefined : slot;
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = syllables.length - 1;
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
    setActive(next);
    cells.current[next]?.focus();
  }

  return (
    <div className={`track${comparing ? " track--compare" : ""}`}>
      <p id={descriptionId} className="visually-hidden">
        {comparing ? `Required ${spaced(required)}. ` : ""}
        Found {spaced(found)}.
      </p>
      {comparing && !aligned ? (
        <div className="track__required-strip" aria-hidden="true">
          {[...required].map((slot, i) => (
            <Mark key={i} slot={slot as Slot} kind="required" />
          ))}
        </div>
      ) : null}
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
          {syllables.map((syllable, i) => {
            const need = needAt(i);
            const mismatch = need !== undefined && need !== syllable.weight;
            const state = states?.[i];
            return (
              <div
                key={i}
                role="gridcell"
                ref={(el) => {
                  cells.current[i] = el;
                }}
                className="syl"
                data-weight={syllable.weight}
                data-mismatch={mismatch || undefined}
                data-pada-end={syllable.padaFinal || undefined}
                data-yati={breaks.has(i) || undefined}
                data-ink={state?.ink}
                data-sounding={state?.sounding || undefined}
                data-tap={state?.tap}
                tabIndex={i === active ? 0 : -1}
                aria-label={describe(syllable, need, mismatch, state?.tap)}
                onFocus={() => setActive(i)}
              >
                {aligned ? (
                  <Mark slot={required[i] as Slot} kind="required" />
                ) : null}
                {!comparing ? (
                  <Mark slot={syllable.weight} kind="found" />
                ) : null}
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

function Mark({ slot, kind }: { slot: Slot; kind: "required" | "found" }) {
  return (
    <span className={`mark mark--${kind}`} data-slot={slot} aria-hidden="true">
      <span className="mark__glyph">{slot === "?" ? "·" : GLYPH[slot]}</span>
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
  need: Slot | undefined,
  mismatch: boolean,
  tap?: "hit" | "miss",
): string {
  const parts = [
    `syllable ${syllable.index + 1}`,
    syllable.text,
    NAME[syllable.naturalWeight],
  ];
  if (mismatch && need && need !== "?") parts.push(`should be ${NAME[need]}`);
  if (syllable.padaFinal) parts.push("pāda end, counts as guru");
  if (tap) parts.push(tap === "hit" ? "your tap matched" : "your tap missed");
  return parts.join(", ");
}

function spaced(pattern: string): string {
  return [...pattern].join(" ");
}
