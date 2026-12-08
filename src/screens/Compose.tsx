import { useEffect, useRef, useState } from "react";
import type { LoopState, Mode, RoundResult } from "../agent/loop";
import { mockProvider } from "../agent/providers/mock";
import {
  listModels,
  proxyProvider,
  type ModelInfo,
} from "../agent/providers/proxy";
import { recordingProvider } from "../agent/providers/recording";
import type { LLMProvider } from "../agent/providers/types";
import { errorText, runLoop } from "../agent/run";
import {
  loadTrace,
  loadTraceIndex,
  type TraceIndexEntry,
  type TraceTurn,
} from "../agent/trace";
import { getRun, historyAvailable, saveRun } from "../history/db";
import { formatSavedAt, savedRunOf, type SavedRun } from "../history/runs";
import { Link } from "../router/Link";
import { navigate, useSearchParam } from "../router/history";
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

/** Where the verses come from: a recorded run (replayed, works offline) or a live model through the proxy. */
type Poet =
  | { kind: "recorded"; key: string; label: string; model: string }
  | { kind: "live"; key: string; label: string; model: ModelInfo };

interface RunSource {
  label: string;
  synthetic: boolean;
  live: boolean;
  note?: string;
}

interface SideRun {
  source: RunSource;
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

/** The Worker's URL. In development it defaults to `npm run worker:dev`; production builds set VITE_PROXY_URL. */
const PROXY_URL: string | null =
  import.meta.env.VITE_PROXY_URL ||
  (import.meta.env.DEV ? "http://localhost:8787" : null);

const DEFAULT_TOPIC = "The monsoon reaching Bengaluru's lakes";

export default function Compose({
  replaySpeed = 1,
  proxyUrl = PROXY_URL,
}: {
  replaySpeed?: number;
  proxyUrl?: string | null;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const [entries, setEntries] = useState<TraceIndexEntry[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsChecked, setModelsChecked] = useState(!proxyUrl);
  const [metreId, setMetreId] = useState("mandakranta");
  const [choice, setChoice] = useState<Choice>("pingala");
  const [poetKey, setPoetKey] = useState<string | null>(null);
  const [liveTopic, setLiveTopic] = useState(DEFAULT_TOPIC);
  const [maxRounds, setMaxRounds] = useState(5);
  const [sound, setSound] = useState(true);
  const [runs, setRuns] = useState<Partial<Record<Side, SideRun>>>({});
  const [running, setRunning] = useState(false);
  /** The saved run on screen, when opened from History (?run=…). */
  const [opened, setOpened] = useState<SavedRun | null>(null);
  const [saveNote, setSaveNote] = useState<"saved" | "failed" | null>(null);
  const runParam = useSearchParam("run");
  const abort = useRef<AbortController | null>(null);
  const player = useRef<RhythmPlayer | null>(null);
  player.current ??= new RhythmPlayer();

  useEffect(() => {
    if (!runParam || !historyAvailable()) return;
    let current = true;
    getRun(runParam)
      .then((run) => {
        if (!current) return;
        if (!run) {
          setLoadError("That saved run isn't in this browser.");
          return;
        }
        abort.current?.abort();
        setRunning(false);
        setMetreId(run.metre);
        setChoice(run.choice);
        setMaxRounds(run.maxRounds);
        setLiveTopic(run.topic);
        setPoetKey(`live:${run.model.id}`);
        setSaveNote(null);
        setLoadError(null);
        setOpened(run);
        const source: RunSource = {
          label: `${run.model.label}, saved run`,
          synthetic: false,
          live: false,
        };
        const shownRuns: Partial<Record<Side, SideRun>> = {};
        for (const side of ["alone", "pingala"] as Side[]) {
          const saved = run.sides[side];
          if (!saved) continue;
          shownRuns[side] = {
            source,
            state: saved.state,
            view: frontRound(saved.state),
            scan: null,
          };
        }
        setRuns(shownRuns);
      })
      .catch(() => {
        if (current) setLoadError("Saved runs couldn't be read.");
      });
    return () => {
      current = false;
    };
  }, [runParam]);

  useEffect(() => {
    loadTraceIndex()
      .then(setEntries)
      .catch(() =>
        setLoadError(
          "Recorded runs couldn't be loaded. Reload the page to try again.",
        ),
      );
  }, []);
  useEffect(() => {
    if (!proxyUrl) return;
    const controller = new AbortController();
    listModels(proxyUrl, controller.signal)
      .then(setModels)
      .catch(() => {
        if (!controller.signal.aborted) setModels([]);
      })
      .finally(() => {
        if (!controller.signal.aborted) setModelsChecked(true);
      });
    return () => controller.abort();
  }, [proxyUrl]);
  useEffect(() => () => abort.current?.abort(), []);

  const metre = metreById(metreId);
  const sides: Side[] = choice === "duel" ? ["alone", "pingala"] : [choice];
  const recorded = recordedPoets(entries ?? [], metreId, sides);
  const live: Poet[] = proxyUrl
    ? models.map((model) => ({
        kind: "live",
        key: `live:${model.id}`,
        label: model.label,
        model,
      }))
    : [];
  const poets = [...recorded, ...live];
  const poet = poets.find((p) => p.key === poetKey) ?? poets[0];
  const isLive = poet?.kind === "live";
  const entryFor = (model: string, side: Side) =>
    entries?.find(
      (e) => e.metre === metreId && e.mode === side && e.model === model,
    );
  const topic =
    poet?.kind === "recorded"
      ? (entryFor(poet.model, sides[sides.length - 1])?.topic ?? "")
      : liveTopic;
  const available = poet !== undefined && (!isLive || liveTopic.trim() !== "");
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

  async function compose(chosen: Poet | undefined = poet) {
    if (!chosen) return;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    if (sound) player.current?.unlock();
    setRuns({});
    setRunning(true);
    setSaveNote(null);
    setOpened(null);
    if (runParam) navigate("/compose", { replace: true });
    const startedAt = new Date();
    const finished: Partial<
      Record<Side, { state: LoopState; turns: TraceTurn[] }>
    > = {};
    try {
      await Promise.all(
        sides.map(async (side) => {
          let provider: LLMProvider;
          let source: RunSource;
          let runTopic: string;
          const turns: TraceTurn[] = [];
          let round = 1;
          if (chosen.kind === "live") {
            if (!proxyUrl) return;
            provider = recordingProvider(
              proxyProvider(proxyUrl, chosen.model),
              turns,
              () => round,
            );
            source = {
              label: `${chosen.label}, live`,
              synthetic: false,
              live: true,
            };
            runTopic = liveTopic.trim();
          } else {
            const entry = entryFor(chosen.model, side);
            if (!entry) return;
            const trace = await loadTrace(entry);
            provider = mockProvider(trace, { speed: replaySpeed });
            source = {
              label: trace.synthetic
                ? "Hand-made example"
                : `${trace.label ?? trace.model}, recorded`,
              synthetic: trace.synthetic,
              live: false,
              note: trace.note,
            };
            runTopic = trace.topic;
          }
          const state = await runLoop({
            provider,
            config: {
              metre,
              topic: runTopic,
              mode: side,
              maxRounds,
              level: "full",
            },
            signal: controller.signal,
            onState: (state) => {
              round = state.rounds.length + 1;
              setSide(side, (run) => ({
                source,
                state,
                view: frontRound(state),
                scan: run?.scan ?? null,
              }));
            },
            afterScore: (scored) => sweep(side, scored, controller.signal),
          });
          finished[side] = { state, turns };
        }),
      );
    } catch {
      setLoadError(
        "A recorded run couldn't be loaded. Reload the page to try again.",
      );
    } finally {
      if (abort.current === controller) setRunning(false);
    }
    if (chosen.kind === "live") await keep(chosen.model, startedAt, finished);
  }

  /** Saves a finished live run (also a stopped or failed one) to this browser's History. */
  async function keep(
    model: ModelInfo,
    savedAt: Date,
    sidesRun: Partial<Record<Side, { state: LoopState; turns: TraceTurn[] }>>,
  ) {
    if (!historyAvailable()) return;
    const saved = savedRunOf({
      id: crypto.randomUUID(),
      savedAt,
      choice,
      model: { id: model.id, label: model.label },
      sides: sidesRun,
    });
    if (!saved) return;
    try {
      await saveRun(saved);
      setSaveNote("saved");
    } catch {
      setSaveNote("failed");
    }
  }

  function stop() {
    abort.current?.abort();
    setRunning(false);
  }

  /** After a live failure: switch to the first recorded run for this metre and replay it (HANDOFF §7.6). */
  const replayRecorded =
    recorded.length > 0
      ? () => {
          setPoetKey(recorded[0].key);
          void compose(recorded[0]);
        }
      : undefined;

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
          <label htmlFor="compose-poet">Poet</label>
          <select
            id="compose-poet"
            value={poet?.key ?? ""}
            onChange={(e) => setPoetKey(e.target.value)}
            disabled={running || poets.length === 0}
          >
            {recorded.length > 0 ? (
              <optgroup label="Recorded runs (work offline)">
                {recorded.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {live.length > 0 ? (
              <optgroup label="Live models">
                {live.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.label}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
          {modelsChecked && live.length === 0 ? (
            <p className="field__hint">
              Live models are unavailable right now; recorded runs still work.
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="compose-topic">Topic</label>
          <input
            id="compose-topic"
            value={topic}
            readOnly={!isLive}
            disabled={running && isLive}
            maxLength={120}
            onChange={(e) => setLiveTopic(e.target.value)}
            aria-describedby="compose-topic-hint"
          />
          <p id="compose-topic-hint" className="field__hint">
            {isLive
              ? "Sent to the model provider with the prompt. Leave out names and personal details."
              : "Recorded runs keep their own topic."}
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
        </div>

        <div className="compose-form__actions">
          <button
            type="submit"
            className="button button--primary"
            disabled={!running && !available}
          >
            {running ? "Stop" : "Compose verse"}
          </button>
          {poet === undefined && entries !== null && modelsChecked ? (
            <p className="field__hint">
              No recorded run for {metre.name} yet. Recorded runs exist for
              anuṣṭubh and mandākrāntā.
            </p>
          ) : null}
          {isLive && liveTopic.trim() === "" ? (
            <p className="field__hint">Write a topic first.</p>
          ) : null}
          {saveNote === "saved" ? (
            <p className="field__hint" role="status">
              Saved in this browser. <Link to="/history">See all runs</Link>
            </p>
          ) : null}
          {saveNote === "failed" ? (
            <p className="compose-error">
              This run couldn't be saved. The browser may be out of space or in
              private mode.
            </p>
          ) : null}
          {loadError ? <p className="compose-error">{loadError}</p> : null}
        </div>
      </form>

      {opened ? (
        <p className="compose-opened">
          Saved run from {formatSavedAt(opened.savedAt)}. Compose verse to run
          it again live. <Link to="/history">All runs</Link>
        </p>
      ) : null}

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
              onReplay={runs[side]?.source.live ? replayRecorded : undefined}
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
  onReplay,
}: {
  side: Side;
  run: SideRun;
  metre: Metre;
  titled: boolean;
  onView: (view: number) => void;
  onReplay?: () => void;
}) {
  const [showSent, setShowSent] = useState(false);
  const { state, source, scan } = run;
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
        {source.synthetic ? <span className="chip">synthetic data</span> : null}
        <p className="side__poet">{source.label}</p>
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
          {round.usage ? (
            <p className="side__tokens">
              Tokens this round: {round.usage.in.toLocaleString("en-IN")} in ·{" "}
              {round.usage.out.toLocaleString("en-IN")} out
            </p>
          ) : null}
          <EndNote state={state} />
          <p className="gloss">
            <span className="gloss__label">
              AI translation, not checked by a Sanskritist:
            </span>{" "}
            “{round.gloss}”
          </p>
          {source.note ? <p className="side__note">{source.note}</p> : null}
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
        <div className="compose-failure">
          <p className="compose-error" role="alert">
            {errorText(state.error.kind)}
          </p>
          {onReplay ? (
            <button
              type="button"
              className="button button--quiet"
              onClick={onReplay}
            >
              Replay recorded run
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** Recorded runs for this metre, one per model, that cover every side shown. Real recordings come first. */
function recordedPoets(
  entries: readonly TraceIndexEntry[],
  metreId: string,
  sides: readonly Side[],
): Poet[] {
  const poets: Poet[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (entry.metre !== metreId || seen.has(entry.model)) continue;
    seen.add(entry.model);
    const covers = sides.every((side) =>
      entries.some(
        (e) =>
          e.metre === metreId && e.mode === side && e.model === entry.model,
      ),
    );
    if (!covers) continue;
    poets.push({
      kind: "recorded",
      key: `recorded:${entry.model}`,
      label: entry.synthetic
        ? "Hand-made example (synthetic)"
        : (entry.label ?? entry.model),
      model: entry.model,
    });
  }
  return poets;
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
