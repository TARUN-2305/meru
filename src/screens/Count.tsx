import { useEffect, useRef, useState, type CSSProperties } from "react";
import { RhythmPlayer } from "../audio/player";
import { RECITE_TIMING, scheduleRhythm } from "../audio/rhythm";
import { EvidenceNote } from "../components/EvidenceNote";
import { PatternGlyphs } from "../components/PatternGlyphs";
import { metreById } from "../data";
import { Link } from "../router/Link";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { binaryValue, prastara, type Weight } from "../prosody";
import {
  laghusInRow,
  nashtaSteps,
  parsePattern,
  uddishtaSteps,
} from "./count/trace";
import "./Count.css";

const MANDAKRANTA = (() => {
  const metre = metreById("mandakranta");
  return metre.kind === "fixed" ? metre.pattern : "";
})();

export default function Count() {
  const player = useRef<RhythmPlayer | null>(null);
  player.current ??= new RhythmPlayer();
  const findRow = useRef<HTMLElement>(null);
  const [pattern, setPattern] = useState("LGG");

  function play(p: string) {
    player.current?.unlock();
    player.current?.play(scheduleRhythm([...p] as Weight[], RECITE_TIMING));
  }

  function showRowOf(p: string) {
    setPattern(p);
    findRow.current?.scrollIntoView({ block: "start" });
    findRow.current?.focus({ preventScroll: true });
  }

  useEffect(() => () => player.current?.stop(), []);

  return (
    <section className="screen count" aria-labelledby="screen-title">
      <h1 id="screen-title">Count</h1>
      <p className="screen-lead">
        Piṅgala's procedures, in order: list every pattern of light (laghu, ।)
        and heavy (guru, ऽ) syllables, find the row of a pattern, and find the
        pattern at a row.
      </p>

      <Prastara onPlay={play} onFind={showRowOf} />

      <section
        className="count-step"
        aria-labelledby="find-row"
        ref={findRow}
        tabIndex={-1}
      >
        <h2 id="find-row">2. Find the row (uddiṣṭa)</h2>
        <Uddishta pattern={pattern} onChange={setPattern} onPlay={play} />
      </section>

      <Nashta onFind={showRowOf} />

      <Puzzle onShow={() => showRowOf(MANDAKRANTA)} />

      <p>
        <Link to="/meru">See the patterns counted as a triangle: the meru</Link>
      </p>

      <EvidenceNote id="pratyayas" />
    </section>
  );
}

function Prastara({
  onPlay,
  onFind,
}: {
  onPlay: (p: string) => void;
  onFind: (p: string) => void;
}) {
  const [n, setN] = useState(3);
  const rows = prastara(n);
  return (
    <section className="count-step" aria-labelledby="list">
      <h2 id="list">1. List every pattern (prastāra)</h2>
      <p className="count-text">
        Start with all guru. Each new row changes the first guru to laghu and
        copies the rest from the row above; the syllables before it return to
        guru. There are 2ⁿ rows.
      </p>
      <fieldset className="count-field">
        <legend>Syllables</legend>
        <div className="segmented segmented--small">
          {[1, 2, 3, 4, 5, 6].map((value) => (
            <label key={value} className="segmented__option">
              <input
                type="radio"
                name="prastara-n"
                checked={n === value}
                onChange={() => setN(value)}
              />
              <span>{value}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <ol
        className="prastara"
        key={n}
        aria-label={`All ${rows.length} patterns of ${n} syllables`}
      >
        {rows.map((p, i) => (
          <li key={p} style={{ "--i": i } as CSSProperties}>
            <span className="prastara__row">{i + 1}</span>
            <PatternGlyphs pattern={p} className="prastara__glyphs" />
            <button
              type="button"
              className="button button--quiet prastara__action"
              onClick={() => onPlay(p)}
            >
              Play<span className="visually-hidden"> row {i + 1}</span>
            </button>
            <button
              type="button"
              className="button button--quiet prastara__action"
              onClick={() => onFind(p)}
            >
              Trace<span className="visually-hidden"> row {i + 1}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Uddishta({
  pattern,
  onChange,
  onPlay,
}: {
  pattern: string;
  onChange: (p: string) => void;
  onPlay: (p: string) => void;
}) {
  const steps = uddishtaSteps(pattern);
  const row = steps.at(-1)?.after ?? 1;
  const value = binaryValue(pattern);
  return (
    <>
      <p className="count-text">
        Start at 1. From the last syllable to the first, double the number, and
        subtract 1 for each guru.
      </p>
      <div className="count-field">
        <label htmlFor="uddishta-pattern">Pattern (type L and G)</label>
        <div className="count-inline">
          <input
            id="uddishta-pattern"
            className="text-input"
            value={pattern}
            maxLength={20}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) =>
              onChange(parsePattern(e.target.value).slice(0, 20))
            }
          />
          <button
            type="button"
            className="button button--quiet"
            onClick={() => onPlay(pattern)}
            disabled={!pattern}
          >
            Play
          </button>
        </div>
        <PatternGlyphs pattern={pattern} className="count-pattern" />
      </div>
      {pattern ? (
        <div className="count-trace">
          <table>
            <caption className="visually-hidden">Uddiṣṭa, step by step</caption>
            <thead>
              <tr>
                <th scope="col">Syllable</th>
                <th scope="col">Weight</th>
                <th scope="col">Number</th>
              </tr>
            </thead>
            <tbody>
              {steps.map((s) => (
                <tr key={s.index}>
                  <td>{s.index + 1}</td>
                  <td>
                    {s.weight === "G"
                      ? "guru: double, subtract 1"
                      : "laghu: double"}
                  </td>
                  <td>
                    {s.before} → {s.after}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="count-result" aria-live="polite">
            Row {row.toLocaleString("en-IN")} of{" "}
            {(2 ** pattern.length).toLocaleString("en-IN")}
          </p>
          <div className="count-binary">
            <p>
              As a modern reading: write guru as 0 and laghu as 1, least
              significant digit on the left.
            </p>
            <p className="count-binary__digits">
              {[...pattern].map((w) => (w === "L" ? "1" : "0")).join(" ")}{" "}
              <span>
                = {value.toLocaleString("en-IN")}, and{" "}
                {value.toLocaleString("en-IN")} + 1 ={" "}
                {row.toLocaleString("en-IN")}
              </span>
            </p>
            <EvidenceNote id="binary-equivalence" compact />
          </div>
        </div>
      ) : (
        <p className="count-text">Type a pattern to trace it.</p>
      )}
    </>
  );
}

function Nashta({ onFind }: { onFind: (p: string) => void }) {
  const [n, setN] = useState(4);
  const [row, setRow] = useState(11);
  const max = 2 ** n;
  const valid = Number.isInteger(row) && row >= 1 && row <= max;
  const steps = valid ? nashtaSteps(n, row) : [];
  const result = steps.map((s) => s.weight).join("");
  return (
    <section className="count-step" aria-labelledby="find-pattern">
      <h2 id="find-pattern">3. Find the pattern (naṣṭa)</h2>
      <p className="count-text">
        Going from the first syllable: an even number gives laghu and is halved;
        an odd number gives guru, add 1 and halve.
      </p>
      <div className="count-inline">
        <div className="count-field">
          <label htmlFor="nashta-n">Syllables</label>
          <input
            id="nashta-n"
            className="text-input text-input--number"
            type="number"
            min={1}
            max={20}
            value={n}
            onChange={(e) =>
              setN(Math.min(20, Math.max(1, Number(e.target.value) || 1)))
            }
          />
        </div>
        <div className="count-field">
          <label htmlFor="nashta-row">
            Row (1 to {max.toLocaleString("en-IN")})
          </label>
          <input
            id="nashta-row"
            className="text-input text-input--number"
            type="number"
            min={1}
            max={max}
            value={Number.isNaN(row) ? "" : row}
            onChange={(e) => setRow(Number.parseInt(e.target.value, 10))}
          />
        </div>
      </div>
      {valid ? (
        <div className="count-trace">
          <table>
            <caption className="visually-hidden">Naṣṭa, step by step</caption>
            <thead>
              <tr>
                <th scope="col">Syllable</th>
                <th scope="col">Number</th>
                <th scope="col">Gives</th>
              </tr>
            </thead>
            <tbody>
              {steps.map((s) => (
                <tr key={s.index}>
                  <td>{s.index + 1}</td>
                  <td>
                    {s.before} → {s.after}
                  </td>
                  <td>{s.weight === "L" ? "even: laghu" : "odd: guru"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="count-result" aria-live="polite">
            Row {row.toLocaleString("en-IN")} is{" "}
            <PatternGlyphs pattern={result} />
          </p>
          <button
            type="button"
            className="button button--quiet"
            onClick={() => onFind(result)}
          >
            Check it: find this pattern's row
          </button>
        </div>
      ) : (
        <p className="count-text">
          Choose a row from 1 to {max.toLocaleString("en-IN")}.
        </p>
      )}
    </section>
  );
}

/** "Where is mandākrāntā among 131,072 patterns?" Every pattern of 17 syllables is one point; the answer glows. */
function Puzzle({ onShow }: { onShow: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [revealed, setRevealed] = useState(false);
  const target = uddishtaSteps(MANDAKRANTA).at(-1)?.after ?? 1;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext?.("2d");
    if (!el || !ctx) return;
    const width = 512;
    const height = 256;
    const image = ctx.createImageData(width, height);
    // Leaf colour (--tala, #E4CF96), brighter for patterns with more laghus.
    for (let i = 0; i < width * height; i++) {
      const alpha = 40 + Math.round((laghusInRow(i + 1) / 17) * 215);
      image.data.set([0xe4, 0xcf, 0x96, alpha], i * 4);
    }
    ctx.putImageData(image, 0, 0);
  }, []);

  const x = ((target - 1) % 512) / 512;
  const y = Math.floor((target - 1) / 512) / 256;
  return (
    <section className="count-step" aria-labelledby="puzzle">
      <h2 id="puzzle">Where is mandākrāntā among 131,072 patterns?</h2>
      <p className="count-text">
        Every pattern of 17 syllables is one point below, row 1 at the top left,
        512 to a line. Brighter points have more laghus.
      </p>
      <div
        className="leaves"
        data-revealed={revealed || undefined}
        data-motion={!reducedMotion || undefined}
      >
        <canvas ref={canvas} width={512} height={256} aria-hidden="true" />
        {revealed ? (
          <span
            className="leaves__mark"
            aria-hidden="true"
            style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          />
        ) : null}
      </div>
      {revealed ? (
        <p className="count-result" aria-live="polite">
          Mandākrāntā, <PatternGlyphs pattern={MANDAKRANTA} />, is row{" "}
          {target.toLocaleString("en-IN")}.
        </p>
      ) : null}
      <div className="count-inline">
        <button
          type="button"
          className="button button--primary"
          onClick={() => setRevealed(true)}
        >
          Find it
        </button>
        {revealed ? (
          <button
            type="button"
            className="button button--quiet"
            onClick={onShow}
          >
            Show the trace
          </button>
        ) : null}
      </div>
    </section>
  );
}
