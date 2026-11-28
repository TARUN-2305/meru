import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { ClapDetector } from "../audio/clap";
import { RhythmPlayer } from "../audio/player";
import {
  RECITE_TIMING,
  indexAt,
  scheduleRhythm,
  type RhythmEvent,
} from "../audio/rhythm";
import { scoreTaps } from "../audio/tap";
import { Leaf } from "../components/Leaf";
import { MetreTrack } from "../components/MetreTrack";
import { verseSizeFor } from "../components/verse";
import { VERSES, metreById } from "../data";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { syllabify, uddishta, type Syllable, type Weight } from "../prosody";
import { Link } from "../router/Link";
import { addTap, syllableStates, type Moment } from "./hear/moment";
import "./Hear.css";

export const HEAR_TITLE =
  "Every Sanskrit verse is a rhythm of light and heavy syllables.";

/** Verses with clear public-domain provenance. The other verified examples wait for a Sanskrit reader's check. */
const HEAR_VERSE_IDS = ["gita-1-1", "meghaduta-1-1"] as const;

const SILENT_STEP_MS = 45; // first-load incision, per syllable
const RUB_MS = 700; // lampblack sweep across the leaf
const INK_MS = 520; // each syllable's darkening (matches MetreTrack.css)
const TAP_IDLE_MS = 2500; // score after this long without a tap

const GLYPH: Readonly<Record<Weight, string>> = { L: "।", G: "ऽ" };

interface VerseView {
  id: string;
  title: string;
  shortTitle: string;
  metreName: string;
  padas: Syllable[][];
  patterns: string[];
  weights: Weight[];
  padasPerLine: 1 | 2;
  verseSize: number;
}

function viewOf(id: string): VerseView {
  const verse = VERSES.find((v) => v.id === id) ?? VERSES[0];
  const metre = metreById(verse.metre);
  const padas = verse.padas.map((pada) => syllabify(pada));
  const padasPerLine = metre.syllables <= 8 ? 2 : 1;
  const title = verse.source.replace(/\s*\(public domain\)$/, "");
  return {
    id: verse.id,
    title,
    shortTitle: title.replace(/^Kālidāsa, /, ""),
    metreName: metre.name,
    padas,
    patterns: padas.map((syllables) => syllables.map((s) => s.weight).join("")),
    weights: padas.flat().map((s) => s.weight),
    padasPerLine,
    verseSize: verseSizeFor(padasPerLine * metre.syllables),
  };
}

const VIEWS = new Map(HEAR_VERSE_IDS.map((id) => [id, viewOf(id)]));

const canAnimate = () => typeof requestAnimationFrame === "function";

export default function Hear() {
  const reducedMotion = usePrefersReducedMotion();
  const [verseId, setVerseId] = useState<string>(HEAR_VERSE_IDS[0]);
  const view = useMemo(
    () =>
      VIEWS.get(verseId as (typeof HEAR_VERSE_IDS)[number]) ?? viewOf(verseId),
    [verseId],
  );
  const [moment, setMoment] = useState<Moment>(() =>
    reducedMotion || !canAnimate()
      ? { kind: "rest" }
      : { kind: "incise", index: -1, audible: false },
  );
  const [clapError, setClapError] = useState<string | null>(null);

  const leafRef = useRef<HTMLDivElement>(null);
  const stylusRef = useRef<HTMLSpanElement>(null);
  const padRef = useRef<HTMLButtonElement>(null);
  const player = useRef<RhythmPlayer | null>(null);
  const clap = useRef<ClapDetector | null>(null);
  const events = useRef<RhythmEvent[]>([]);

  player.current ??= new RhythmPlayer();
  clap.current ??= new ClapDetector();

  const states = syllableStates(
    moment,
    view.padas.map((p) => p.length),
  );

  // --- Incision: the stylus walks the syllables; on Play it walks in time with the audio clock.
  const beginRub = useCallback(() => {
    const leaf = leafRef.current;
    if (leaf) {
      const box = leaf.getBoundingClientRect();
      for (const cell of leaf.querySelectorAll<HTMLElement>(".syl")) {
        const r = cell.getBoundingClientRect();
        const along =
          (r.left + r.width / 2 - box.left) / Math.max(box.width, 1);
        cell.style.setProperty(
          "--ink-delay",
          `${Math.round(along * RUB_MS)}ms`,
        );
      }
      // A long metre scrolled with the stylus; bring the start of the verse back as the rub begins.
      leaf.parentElement?.scrollTo({ left: 0, behavior: "smooth" });
    }
    setMoment({ kind: "rub" });
  }, []);

  const incising =
    moment.kind === "incise" ? (moment.audible ? "audible" : "silent") : null;
  const total = view.weights.length;

  useEffect(() => {
    if (!incising || !canAnimate()) return;
    const started = performance.now();
    let frame = 0;
    const step = () => {
      const index =
        incising === "audible"
          ? indexAt(events.current, player.current?.elapsedMs() ?? 0)
          : Math.floor((performance.now() - started) / SILENT_STEP_MS);
      if (index >= total) {
        beginRub();
        return;
      }
      setMoment((m) =>
        m.kind === "incise" && m.index !== index ? { ...m, index } : m,
      );
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [incising, total, beginRub]);

  useEffect(() => {
    if (moment.kind !== "rub") return;
    const timer = setTimeout(() => {
      leafRef.current
        ?.querySelectorAll<HTMLElement>(".syl")
        .forEach((cell) => cell.style.removeProperty("--ink-delay"));
      setMoment({ kind: "rest" });
    }, RUB_MS + INK_MS);
    return () => clearTimeout(timer);
  }, [moment.kind]);

  // Put the stylus tip on the current syllable, and keep that syllable in view on a scrolling leaf.
  const stylusIndex = moment.kind === "incise" ? moment.index : -1;
  useLayoutEffect(() => {
    const leaf = leafRef.current;
    const stylus = stylusRef.current;
    if (!leaf || !stylus || stylusIndex < 0) return;
    const cell = leaf.querySelectorAll<HTMLElement>(".syl")[stylusIndex];
    const text = cell?.querySelector<HTMLElement>(".syl__text");
    if (!cell || !text) return;
    const box = leaf.getBoundingClientRect();
    const r = text.getBoundingClientRect();
    stylus.style.transform = `translate(${r.left + r.width / 2 - box.left}px, ${r.bottom - box.top - r.height * 0.3}px)`;

    const frame = leaf.parentElement;
    if (frame && frame.scrollWidth > frame.clientWidth) {
      const c = cell.getBoundingClientRect();
      const f = frame.getBoundingClientRect();
      if (c.right > f.right - 24 || c.left < f.left + 24) {
        frame.scrollTo({
          left: frame.scrollLeft + (c.left - f.left) - f.width / 3,
          behavior: reducedMotion ? "auto" : "smooth",
        });
      }
    }
  }, [stylusIndex, reducedMotion]);

  // --- Play rhythm
  const stopEverything = useCallback(() => {
    player.current?.stop();
    clap.current?.stop();
  }, []);

  function play() {
    stopEverything();
    events.current = scheduleRhythm(view.weights, RECITE_TIMING);
    player.current?.play(events.current);
    setMoment({ kind: "incise", index: -1, audible: true });
  }

  function stop() {
    stopEverything();
    setMoment({ kind: "rest" });
  }

  // --- Tap along
  const patterns = view.patterns;
  const registerTap = useCallback(
    (timeMs: number) => {
      setMoment((m) => {
        if (m.kind !== "tap") return m;
        const next = addTap(m, timeMs, patterns[m.pada].length);
        return (
          next ?? {
            kind: "scored",
            pada: m.pada,
            result: scoreTaps([...m.taps, timeMs], patterns[m.pada]),
          }
        );
      });
    },
    [patterns],
  );

  function startTap(pada = 0) {
    stopEverything();
    setClapError(null);
    setMoment({ kind: "tap", pada, taps: [], source: "keys" });
  }

  function tapInput() {
    player.current?.tick();
    registerTap(performance.now());
  }

  function onPadPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    padRef.current?.focus();
    tapInput();
  }

  function onPadKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if ((event.key === " " || event.key === "Enter") && !event.repeat) {
      event.preventDefault();
      tapInput();
    }
  }

  async function listenForClaps() {
    if (moment.kind !== "tap") return;
    setClapError(null);
    try {
      // Claps go straight to scoring with no tick sound, so the speaker never triggers the microphone.
      await clap.current?.start(registerTap);
      setMoment((m) =>
        m.kind === "tap" ? { ...m, taps: [], source: "mic" } : m,
      );
    } catch {
      setClapError(
        "The microphone is blocked or unavailable. Allow it in the browser's site settings, or tap instead.",
      );
    }
  }

  const tapping = moment.kind === "tap";
  const tapCount = moment.kind === "tap" ? moment.taps.length : 0;
  const tapSource = moment.kind === "tap" ? moment.source : null;

  useEffect(() => {
    if (tapping && tapSource === "keys") padRef.current?.focus();
    if (!tapping) clap.current?.stop();
  }, [tapping, tapSource]);

  // Score after a pause, so a visitor who stops early still gets a result.
  useEffect(() => {
    if (!tapping || tapCount === 0) return;
    const timer = setTimeout(() => {
      setMoment((m) =>
        m.kind === "tap"
          ? {
              kind: "scored",
              pada: m.pada,
              result: scoreTaps(m.taps, patterns[m.pada]),
            }
          : m,
      );
    }, TAP_IDLE_MS);
    return () => clearTimeout(timer);
  }, [tapping, tapCount, patterns]);

  useEffect(() => stopEverything, [stopEverything]);

  function chooseVerse(id: string) {
    if (id === verseId) return;
    stopEverything();
    setVerseId(id);
    setMoment(
      reducedMotion || !canAnimate()
        ? { kind: "rest" }
        : { kind: "incise", index: -1, audible: false },
    );
  }

  const playing = moment.kind === "incise" && moment.audible;

  return (
    <section className="screen hear" aria-labelledby="screen-title">
      <h1 id="screen-title">{HEAR_TITLE}</h1>

      <div className="hear-stage" data-moment={moment.kind}>
        <div className="lamplight" aria-hidden="true" />
        <Leaf
          label={`${view.title}, with the weight of every syllable`}
          caption={`${view.title} · ${view.metreName}`}
          verseSize={view.verseSize}
          leafRef={leafRef}
          moment={moment.kind}
          overlay={
            <>
              <span className="leaf__wash" aria-hidden="true">
                <span className="rub-band" />
              </span>
              <span ref={stylusRef} className="stylus" aria-hidden="true">
                <svg viewBox="0 0 24 72" focusable="false">
                  <path className="stylus__shaft" d="M2.5 70 L19 6" />
                  <circle className="stylus__knob" cx="20" cy="4.5" r="3" />
                  <circle className="stylus__point" cx="2.5" cy="70" r="1.8" />
                </svg>
              </span>
            </>
          }
        >
          <div className="verse" data-per-line={view.padasPerLine}>
            {view.padas.map((syllables, i) => (
              <MetreTrack
                key={`${view.id}-${i}`}
                label={`Pāda ${i + 1}`}
                syllables={syllables}
                states={states[i]}
              />
            ))}
          </div>
        </Leaf>
      </div>

      <div className="hear-controls">
        <div className="hear-actions">
          <button
            type="button"
            className="button button--primary"
            onClick={playing ? stop : play}
            disabled={tapping}
          >
            <svg
              className="button__icon"
              viewBox="0 0 16 16"
              aria-hidden="true"
              focusable="false"
            >
              {playing ? (
                <rect x="3.5" y="3.5" width="9" height="9" rx="1" />
              ) : (
                <path d="M4.5 2.8v10.4L13 8z" />
              )}
            </svg>
            {playing ? "Stop" : "Play rhythm"}
          </button>
          <button
            type="button"
            className="button"
            aria-pressed={tapping}
            onClick={() =>
              tapping ? setMoment({ kind: "rest" }) : startTap(0)
            }
          >
            Tap along
          </button>
        </div>

        <fieldset className="segmented">
          <legend className="visually-hidden">Verse</legend>
          {HEAR_VERSE_IDS.map((id) => (
            <label key={id} className="segmented__option">
              <input
                type="radio"
                name="hear-verse"
                value={id}
                checked={verseId === id}
                onChange={() => chooseVerse(id)}
              />
              <span>{VIEWS.get(id)?.shortTitle}</span>
            </label>
          ))}
        </fieldset>
      </div>

      {moment.kind === "tap" ? (
        <div className="tap-panel">
          <p className="tap-panel__instruction">
            Tap once per syllable of pāda {moment.pada + 1}. Give a light
            syllable one beat and a heavy one two, as if reciting.
          </p>
          <fieldset className="segmented segmented--small">
            <legend className="visually-hidden">Pāda to tap</legend>
            {view.padas.map((_, i) => (
              <label key={i} className="segmented__option">
                <input
                  type="radio"
                  name="tap-pada"
                  checked={moment.pada === i}
                  onChange={() => startTap(i)}
                />
                <span>Pāda {i + 1}</span>
              </label>
            ))}
          </fieldset>
          {moment.source === "keys" ? (
            <button
              ref={padRef}
              type="button"
              className="tap-pad"
              data-count={tapCount}
              onPointerDown={onPadPointerDown}
              onKeyDown={onPadKeyDown}
            >
              <span className="tap-pad__label">Tap</span>{" "}
              <span className="tap-pad__hint">or press Space</span>
            </button>
          ) : (
            <p className="tap-panel__listening">
              Listening. Clap once per syllable.
            </p>
          )}
          <p className="tap-panel__progress" aria-live="polite">
            {tapCount} of {view.padas[moment.pada].length} syllables
          </p>
          {moment.source === "keys" && ClapDetector.supported ? (
            <button
              type="button"
              className="button button--quiet"
              onClick={listenForClaps}
            >
              Clap instead
            </button>
          ) : null}
          {clapError ? <p className="tap-panel__error">{clapError}</p> : null}
        </div>
      ) : null}

      {moment.kind === "scored" ? (
        <TapResult
          pada={moment.pada}
          length={view.padas[moment.pada].length}
          weights={moment.result.weights}
          score={moment.result.score}
          onAgain={() => startTap(moment.pada)}
          onDone={() => setMoment({ kind: "rest" })}
        />
      ) : null}

      <dl className="legend">
        <div>
          <dt aria-label="laghu glyph">।</dt>
          <dd>
            <strong>laghu</strong>, a light syllable: one beat
          </dd>
        </div>
        <div>
          <dt aria-label="guru glyph">ऽ</dt>
          <dd>
            <strong>guru</strong>, a heavy syllable: two beats
          </dd>
        </div>
        <div>
          <dt aria-label="dashed bar">
            <span className="legend__dash" />
          </dt>
          <dd>the last syllable of a pāda always counts as guru</dd>
        </div>
      </dl>
    </section>
  );
}

function TapResult({
  pada,
  length,
  weights,
  score,
  onAgain,
  onDone,
}: {
  pada: number;
  length: number;
  weights: Weight[];
  score: number;
  onAgain: () => void;
  onDone: () => void;
}) {
  const complete = weights.length === length;
  const pattern = weights.join("");
  const scoreRef = useRef<HTMLParagraphElement>(null);
  // The tap pad that held focus is gone; put focus on the score so it is read out and Tab continues from here.
  useEffect(() => {
    scoreRef.current?.focus();
  }, []);
  return (
    <div className="tap-result" role="status">
      <p className="tap-result__score" ref={scoreRef} tabIndex={-1}>
        You matched {score} of {length} syllables in pāda {pada + 1}.
      </p>
      {complete ? (
        <p>
          Your rhythm{" "}
          <span className="rhythm-glyphs" aria-hidden="true">
            {weights.map((w) => GLYPH[w]).join(" ")}
          </span>
          <span className="visually-hidden">{[...pattern].join(" ")}</span> is
          row {uddishta(pattern).toLocaleString("en-US")} of{" "}
          {(2 ** length).toLocaleString("en-US")} in the prastāra, Piṅgala's
          ordered list of every {length}-syllable pattern.{" "}
          <Link to={`/count?pattern=${pattern}`}>See how the row is found</Link>
        </p>
      ) : (
        <p>
          Tap every syllable of the pāda to see which row your rhythm is in.
        </p>
      )}
      <div className="hear-actions">
        <button type="button" className="button" onClick={onAgain}>
          Try again
        </button>
        <button type="button" className="button button--quiet" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}
