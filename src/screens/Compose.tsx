import { useEffect, useRef, useState } from "react";
import type { LoopState, Mode, RoundResult } from "../agent/loop";
import { mockProvider } from "../agent/providers/mock";
import { errorText, runLoop } from "../agent/run";
import {
  loadTrace,
  loadTraceIndex,
  type Trace,
  type TraceIndexEntry,
} from "../agent/trace";
import { RhythmPlayer } from "../audio/player";
import { SCAN_TIMING, scheduleRhythm, type RhythmEvent } from "../audio/rhythm";
import { Leaf } from "../components/Leaf";
import { MetreTrack } from "../components/MetreTrack";
import { Pothi, PothiEdges } from "../components/Pothi";
import { fixesText, verseSizeFor } from "../components/verse";
import { METRES, metreById } from "../data";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";
import { verseFeedback, type Metre, type Weight } from "../prosody";
import "./Compose.css";

type Side = Extract<Mode, "alone" | "pingala">;
type Choice = Side | "duel";

interface SideRun {
  trace: Trace;
  state: LoopState;
  /** Round on the front leaf. */
  view: number;
  /** The corrector's sweep over round `round`: syllables passed, per pāda. */
  scan: { round: number; progress: number[] } | null;
}

const SIDE_NAME: Readonly<Record<Side, string>> = {
  alone: "LLM alone",
  pingala: "LLM + Piṅgala",
};

const GLYPH: Readonly<Record<Weight, string>> = { L: "।", G: "ऽ" };

const canAnimate = () => typeof requestAnimationFrame === "function";

export default function Compose({ replaySpeed = 1 }: { replaySpeed?: number }) {
  const reducedMotion = usePrefersReducedMotion();
  const [entries, setEntries] = useState<TraceIndexEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [metreId, setMetreId] = useState("mandakranta");
  const [choice, setChoice] = useState<Choice>("pingala");
  const [maxRounds, setMaxRounds] = useState(5);
  const [sound, setSound] = useState(true);
  const [runs, setRuns] = useState<Partial<Record<Side, SideRun>>>({});
  const [running, setRunning] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const player = useRef<RhythmPlayer | null>(null);
  player.current ??= new RhythmPlayer();

  useEffect(() => {
    loadTraceIndex()
      .then(setEntries)
      .catch(() =>
        setLoadError(
          "Recorded runs couldn't be loaded. Reload the page to try again.",
        ),
      );
  }, []);
  useEffect(() => () => abort.current?.abort(), []);

  const metre = metreById(metreId);
  const sides: Side[] = choice === "duel" ? ["alone", "pingala"] : [choice];
  const entryFor = (side: Side) =>
    entries?.find((e) => e.metre === metreId && e.mode === side);
  const available = entries !== null && sides.every((side) => entryFor(side));
  const topic = entryFor(sides[sides.length - 1])?.topic ?? "";
  const soundSide: Side = sides[sides.length - 1];

  function setSide(
    side: Side,
    update: (run: SideRun | undefined) => SideRun | undefined,
  ) {
    setRuns((all) => ({ ...all, [side]: update(all[side]) }));
  }

  /** The corrector's scan (HANDOFF §5.5): a playhead per revised pāda at the metre's tempo; vermilion stamps as it passes. */
  function sweep(
    side: Side,
    round: RoundResult,
    signal: AbortSignal,
  ): Promise<void> {
    if (reducedMotion || !canAnimate() || replaySpeed === 0)
      return Promise.resolve();
    const schedules = round.feedback.padas.map((p) =>
      scheduleRhythm(
        p.syllables.map((s) => s.weight),
        SCAN_TIMING,
      ),
    );
    const sweeping = round.revised;
    const audible = sound && side === soundSide;
    const voiced = sweeping.indexOf(true);
    let lastVoiced = 0;
    const started = performance.now();

    return new Promise((resolve) => {
      const finish = () => {
        setSide(side, (run) => (run ? { ...run, scan: null } : run));
        resolve();
      };
      const step = () => {
        if (signal.aborted) {
          finish();
          return;
        }
        const elapsed = performance.now() - started;
        const progress = schedules.map((events, p) =>
          sweeping[p] ? passed(events, elapsed) : events.length,
        );
        if (audible && voiced >= 0 && progress[voiced] > lastVoiced) {
          lastVoiced = progress[voiced];
          player.current?.note(schedules[voiced][lastVoiced - 1].weight);
        }
        setSide(side, (run) =>
          run ? { ...run, scan: { round: round.round, progress } } : run,
        );
        if (progress.every((value, p) => value >= schedules[p].length)) {
          setTimeout(finish, 280);
          return;
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  async function compose() {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    if (sound) player.current?.unlock();
    setRuns({});
    setRunning(true);
    try {
      await Promise.all(
        sides.map(async (side) => {
          const entry = entryFor(side);
          if (!entry) return;
          const trace = await loadTrace(entry);
          await runLoop({
            provider: mockProvider(trace, { speed: replaySpeed }),
            config: {
              metre,
              topic: trace.topic,
              mode: side,
              maxRounds,
              level: "full",
            },
            signal: controller.signal,
            onState: (state) =>
              setSide(side, (run) => ({
                trace,
                state,
                view: frontRound(state),
                scan: run?.scan ?? null,
              })),
            afterScore: (round) => sweep(side, round, controller.signal),
          });
        }),
      );
    } catch {
      setLoadError(
        "A recorded run couldn't be loaded. Reload the page to try again.",
      );
    } finally {
      if (abort.current === controller) setRunning(false);
    }
  }

  function stop() {
    abort.current?.abort();
    setRunning(false);
  }

  const shown = sides.filter((side) => runs[side]);

  return (
    <section className="screen compose" aria-labelledby="screen-title">
      <div className="compose-intro">
        <h1 id="screen-title">Compose</h1>
        <p className="screen-lead">
          An LLM writes a verse in the metre you pick. Piṅgala's rules check
          every syllable and send the fixes back, round by round.
        </p>
      </div>

      <form
        className="compose-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (running) stop();
          else void compose();
        }}
      >
        <div className="field">
          <label htmlFor="compose-metre">Metre</label>
          <select
            id="compose-metre"
            value={metreId}
            onChange={(e) => setMetreId(e.target.value)}
            disabled={running}
          >
            {METRES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} · {m.syllables} syllables
              </option>
            ))}
          </select>
          <MetrePattern metre={metre} />
        </div>

        <div className="field">
          <label htmlFor="compose-topic">Topic</label>
          <input
            id="compose-topic"
            value={topic}
            readOnly
            aria-describedby="compose-topic-hint"
          />
          <p id="compose-topic-hint" className="field__hint">
            Recorded runs keep their own topic. Live models are not connected
            yet.
          </p>
        </div>

        <fieldset className="field">
          <legend>Mode</legend>
          <div className="segmented">
            {(["alone", "pingala", "duel"] as Choice[]).map((value) => (
              <label key={value} className="segmented__option">
                <input
                  type="radio"
                  name="compose-mode"
                  value={value}
                  checked={choice === value}
                  onChange={() => setChoice(value)}
                  disabled={running}
                />
                <span>
                  {value === "duel" ? "Side by side" : SIDE_NAME[value]}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="compose-form__row">
          <div className="field field--inline">
            <label htmlFor="compose-rounds">Rounds</label>
            <select
              id="compose-rounds"
              value={maxRounds}
              onChange={(e) => setMaxRounds(Number(e.target.value))}
              disabled={running}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <label className="checkbox">
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => setSound(e.target.checked)}
            />
            <span>Sound</span>
          </label>
          <p className="compose-model">
            Model: recorded run <span className="chip">synthetic data</span>
          </p>
        </div>

        <div className="compose-form__actions">
          <button
            type="submit"
            className="button button--primary"
            disabled={!running && !available}
          >
            {running ? "Stop" : "Compose verse"}
          </button>
          {!available && entries !== null ? (
            <p className="field__hint">
              No recorded run for {metre.name} yet. Recorded runs exist for
              anuṣṭubh and mandākrāntā.
            </p>
          ) : null}
          {loadError ? <p className="compose-error">{loadError}</p> : null}
        </div>
      </form>

      {choice === "duel" && shown.length > 0 ? (
        <Race runs={runs} metre={metre} />
      ) : null}

      {shown.length === 0 ? (
        <Leaf label="Empty leaf" verseSize={24}>
          <p className="compose-empty">Pick a metre, then compose a verse.</p>
        </Leaf>
      ) : (
        <div
          className={`compose-stage${shown.length > 1 ? " compose-stage--duel" : ""}`}
        >
          {shown.map((side) => (
            <SidePanel
              key={side}
              side={side}
              run={runs[side] as SideRun}
              metre={metre}
              titled={shown.length > 1}
              onView={(view) =>
                setSide(side, (run) => (run ? { ...run, view } : run))
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}

function SidePanel({
  side,
  run,
  metre,
  titled,
  onView,
}: {
  side: Side;
  run: SideRun;
  metre: Metre;
  titled: boolean;
  onView: (view: number) => void;
}) {
  const [showSent, setShowSent] = useState(false);
  const { state, trace, scan } = run;
  const config = state.config;
  const round = state.rounds[run.view];
  const maxRounds = config?.maxRounds ?? 5;
  const yati = metre.kind === "fixed" ? metre.yati : undefined;
  const sent =
    round && !round.feedback.fits && side === "pingala"
      ? verseFeedback(metre, round.padas, config?.level ?? "full").text
      : null;

  return (
    <section className="side" aria-label={SIDE_NAME[side]}>
      <header className="side__head">
        {titled ? <h2>{SIDE_NAME[side]}</h2> : null}
        <p className="side__round">
          {round
            ? side === "alone"
              ? `One draft · ${fixesText(round.fixes)}`
              : `Round ${round.round} of ${maxRounds} · ${fixesText(round.fixes)}`
            : "Waiting for the first draft"}
        </p>
        {trace.synthetic ? <span className="chip">synthetic data</span> : null}
      </header>

      <p className="side__status" aria-live="polite">
        {statusText(state, run.scan !== null)}
      </p>

      {round ? (
        <Pothi
          label={`Rounds of ${SIDE_NAME[side]}`}
          rounds={state.rounds}
          active={run.view}
          onSelect={onView}
          idPrefix={`pothi-${side}`}
        >
          <Leaf
            key={`${side}-${round.round}`}
            label={`${SIDE_NAME[side]}, round ${round.round}`}
            verseSize={verseSizeFor(metre.syllables)}
            overlay={<PothiEdges count={state.rounds.length - 1} />}
          >
            <div className="compose-verse">
              {round.feedback.padas.map((pada, i) => {
                const input = pada.issues.find(
                  (issue) => issue.type === "input",
                );
                return (
                  <div
                    key={i}
                    className="compose-pada"
                    data-fits={pada.fits || undefined}
                  >
                    <span className="compose-pada__marker">
                      {pada.fits ? (
                        <LockMark />
                      ) : (
                        <span aria-hidden="true">{i + 1}</span>
                      )}
                    </span>
                    {input ? (
                      <p className="compose-pada__error">
                        {round.padas[i]}
                        <span>
                          Not IAST: “{input.char}” at position {input.index + 1}
                          .
                        </span>
                      </p>
                    ) : (
                      <MetreTrack
                        label={`Pāda ${i + 1}${pada.fits ? ", fits, locked" : ""}`}
                        syllables={pada.syllables}
                        required={pada.required}
                        yati={yati}
                        scanProgress={
                          scan?.round === round.round
                            ? scan.progress[i]
                            : undefined
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </Leaf>
        </Pothi>
      ) : null}

      {round ? (
        <div className="side__facts">
          <p>
            Fit: {round.fitPadas} of 4 pādas · {round.fitSyllables} of{" "}
            {round.totalSyllables} syllables
          </p>
          {state.rounds.length > 1 ? <RoundBars rounds={state.rounds} /> : null}
          <EndNote state={state} />
          <p className="gloss">
            <span className="gloss__label">
              AI translation, not checked by a Sanskritist:
            </span>{" "}
            “{round.gloss}”
          </p>
          {trace.note ? <p className="side__note">{trace.note}</p> : null}
          {sent ? (
            <div className="sent">
              <button
                type="button"
                className="button button--quiet"
                aria-expanded={showSent}
                onClick={() => setShowSent((v) => !v)}
              >
                {showSent
                  ? "Hide what Piṅgala sent back"
                  : "Show what Piṅgala sent back"}
              </button>
              {showSent ? (
                <div
                  className="sent__text"
                  role="region"
                  aria-label={`What Piṅgala sent back after round ${round.round}`}
                >
                  {sent}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {state.phase === "error" && state.error ? (
        <p className="compose-error" role="alert">
          {errorText(state.error.kind)}
        </p>
      ) : null}
    </section>
  );
}

/** Fit by round, as text and as bars. */
function RoundBars({ rounds }: { rounds: readonly RoundResult[] }) {
  const total = rounds[0]?.totalSyllables ?? 1;
  return (
    <div className="round-bars">
      <span className="visually-hidden">
        Fit by round: {rounds.map((r) => r.fitSyllables).join(", ")} of {total}{" "}
        syllables.
      </span>
      <span className="round-bars__label" aria-hidden="true">
        By round
      </span>
      <span className="round-bars__bars" aria-hidden="true">
        {rounds.map((r) => (
          <span
            key={r.round}
            className="round-bars__bar"
            data-fits={r.fitSyllables === total || undefined}
            style={{
              height: `${Math.max(12, (100 * r.fitSyllables) / total)}%`,
            }}
          />
        ))}
      </span>
    </div>
  );
}

/** The duel's two fit meters, racing as rounds arrive. */
function Race({
  runs,
  metre,
}: {
  runs: Partial<Record<Side, SideRun>>;
  metre: Metre;
}) {
  const total = metre.syllables * 4;
  return (
    <div className="race">
      {(["alone", "pingala"] as Side[]).map((side) => {
        const rounds = runs[side]?.state.rounds ?? [];
        const latest = rounds.at(-1);
        const fit = latest?.fitSyllables ?? 0;
        return (
          <div key={side} className="race__row">
            <span className="race__name">{SIDE_NAME[side]}</span>
            <span className="race__track" aria-hidden="true">
              <span
                className="race__fill"
                data-side={side}
                style={{ width: `${(100 * fit) / total}%` }}
              />
            </span>
            <span className="race__value">
              {fit} of {total}
              <span className="visually-hidden"> syllables fit</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function EndNote({ state }: { state: LoopState }) {
  if (state.phase !== "done") return null;
  const n = state.rounds.length;
  switch (state.endReason) {
    case "fit":
      return (
        <p className="end-note">
          Every pāda fits after {n === 1 ? "one round" : `${n} rounds`}.
        </p>
      );
    case "max_rounds":
      return (
        <p className="end-note">
          Stopped after {n} rounds. The best round is round{" "}
          {(state.best ?? 0) + 1}.
        </p>
      );
    case "alone": {
      const fit = state.rounds[0]?.fitPadas ?? 0;
      return (
        <p className="end-note">
          One draft and no corrections: {fit} of 4 pādas fit.
        </p>
      );
    }
    default:
      return null;
  }
}

function MetrePattern({ metre }: { metre: Metre }) {
  if (metre.kind === "rule") {
    return (
      <p className="metre-pattern">
        <span aria-hidden="true">
          pādas 1, 3: ? ? ? ? । ऽ ऽ ? · pādas 2, 4: ? ? ? ? । ऽ । ?
        </span>
        <span className="visually-hidden">
          Pattern: in pādas 1 and 3, syllables 5 to 7 are L G G; in pādas 2 and
          4 they are L G L.
        </span>
      </p>
    );
  }
  return (
    <p className="metre-pattern">
      <span aria-hidden="true">
        {[...metre.pattern].map((w) => GLYPH[w as Weight]).join(" ")}
      </span>
      <span className="visually-hidden">
        Pattern {[...metre.pattern].join(" ")}
      </span>
    </p>
  );
}

function LockMark() {
  return (
    <svg
      className="lock-mark"
      viewBox="0 0 12 12"
      focusable="false"
      aria-hidden="true"
    >
      <path d="M6 1 11 6 6 11 1 6z" />
    </svg>
  );
}

function statusText(state: LoopState, scanning: boolean): string {
  if (scanning) return "Piṅgala is scanning the draft…";
  switch (state.phase) {
    case "drafting":
      return state.rounds.length === 0
        ? "The scribe is drafting…"
        : "The scribe is drafting afresh…";
    case "revising":
      return "The scribe is revising the marked pādas…";
    case "idle":
      return state.rounds.length > 0 ? "Stopped." : "";
    default:
      return "";
  }
}

/** Front leaf while a run updates: the latest round, or the best one when the loop stops without a fit. */
function frontRound(state: LoopState): number {
  if (
    state.phase === "done" &&
    state.endReason === "max_rounds" &&
    state.best !== null
  ) {
    return state.best;
  }
  return Math.max(0, state.rounds.length - 1);
}

function passed(events: readonly RhythmEvent[], elapsedMs: number): number {
  let count = 0;
  for (const event of events) if (event.startMs <= elapsedMs) count++;
  return count;
}
