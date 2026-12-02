import { useState, type CSSProperties } from "react";
import { EvidenceNote } from "../components/EvidenceNote";
import { PatternGlyphs } from "../components/PatternGlyphs";
import { matraCount, matraPatterns, meru, prastara } from "../prosody";
import "./Meru.css";

const ROWS = 8; // n = 0 … 7 syllables
const BEATS = 8; // m = 1 … 8 beats

type View = "meru" | "matra";

export default function Meru() {
  const [view, setView] = useState<View>("meru");
  return (
    <section className="screen meru" aria-labelledby="screen-title">
      <h1 id="screen-title">Meru</h1>
      <p className="screen-lead">
        The meru counts patterns. Row n holds the patterns of n syllables,
        sorted by how many laghus they have; each number is the sum of the two
        above it. Counted by beats instead (laghu 1, guru 2), the totals become
        1, 2, 3, 5, 8, 13.
      </p>
      <fieldset className="meru-view">
        <legend className="visually-hidden">Count by</legend>
        <div className="segmented">
          {(
            [
              ["meru", "By laghus (meru)"],
              ["matra", "By beats (mātrā-meru)"],
            ] as const
          ).map(([value, label]) => (
            <label key={value} className="segmented__option">
              <input
                type="radio"
                name="meru-view"
                checked={view === value}
                onChange={() => setView(value)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {view === "meru" ? <Triangle /> : <Beats />}
    </section>
  );
}

function Triangle() {
  const [cell, setCell] = useState<[number, number]>([4, 2]);
  const [n, k] = cell;
  const patterns = prastara(n).filter(
    (p) => [...p].filter((w) => w === "L").length === k,
  );
  return (
    <>
      <div
        className="mountain"
        role="group"
        aria-label="The meru, rows 0 to 7 syllables"
      >
        {Array.from({ length: ROWS }, (_, row) => (
          <div key={row} className="mountain__row">
            {meru(row).map((count, col) => {
              const selected = row === n && col === k;
              return (
                <button
                  key={col}
                  type="button"
                  className="mountain__cell"
                  aria-pressed={selected}
                  aria-label={`${row} syllables, ${col} laghu${col === 1 ? "" : "s"}: ${count} pattern${count === 1 ? "" : "s"}`}
                  style={
                    { "--i": (row * (row + 1)) / 2 + col } as CSSProperties
                  }
                  onClick={() => setCell([row, col])}
                >
                  {count}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <section
        className="meru-list"
        aria-live="polite"
        aria-labelledby="meru-list-title"
      >
        <h2 id="meru-list-title">
          {n} syllables with {k} laghu{k === 1 ? "" : "s"}: {patterns.length}{" "}
          pattern{patterns.length === 1 ? "" : "s"}
        </h2>
        {n > 0 && k > 0 && k < n ? (
          <p className="meru-text">
            {meru(n - 1)[k - 1]} + {meru(n - 1)[k]} = {patterns.length}: the
            patterns ending in laghu plus those ending in guru.
          </p>
        ) : null}
        <ul className="meru-patterns">
          {patterns.map((p) => (
            <li key={p}>
              <PatternGlyphs pattern={p} />
            </li>
          ))}
        </ul>
      </section>
      <EvidenceNote id="meru-halayudha" />
    </>
  );
}

function Beats() {
  const [m, setM] = useState(5);
  const patterns = matraPatterns(m);
  return (
    <>
      <div
        className="beats"
        role="group"
        aria-label="Number of rhythms by total beats"
      >
        {Array.from({ length: BEATS }, (_, i) => {
          const beats = i + 1;
          const count = matraCount(beats);
          return (
            <button
              key={beats}
              type="button"
              className="beats__cell"
              aria-pressed={beats === m}
              style={{ "--i": i } as CSSProperties}
              onClick={() => setM(beats)}
            >
              <span className="beats__count">{count}</span>
              <span className="beats__label">
                {beats} beat{beats === 1 ? "" : "s"}
              </span>
            </button>
          );
        })}
      </div>
      <section
        className="meru-list"
        aria-live="polite"
        aria-labelledby="beats-list-title"
      >
        <h2 id="beats-list-title">
          {m} beat{m === 1 ? "" : "s"}: {patterns.length} rhythm
          {patterns.length === 1 ? "" : "s"}
        </h2>
        {m > 2 ? (
          <p className="meru-text">
            {matraCount(m - 1)} + {matraCount(m - 2)} = {patterns.length}:
            rhythms that start with a laghu (1 beat, then any {m - 1}-beat
            rhythm) plus those that start with a guru (2 beats, then any {m - 2}
            -beat rhythm).
          </p>
        ) : null}
        <ul className="meru-patterns">
          {patterns.map((p) => (
            <li key={p}>
              <PatternGlyphs pattern={p} />
            </li>
          ))}
        </ul>
      </section>
      <EvidenceNote id="matra-fibonacci" />
    </>
  );
}
