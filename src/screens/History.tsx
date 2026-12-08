import { useEffect, useRef, useState } from "react";
import {
  deleteRun,
  historyAvailable,
  listRuns,
  onRunsChanged,
  saveRun,
} from "../history/db";
import {
  formatSavedAt,
  groupByDay,
  parseSavedRuns,
  runFileName,
  runMetreName,
  runModeLabel,
  runResult,
  type SavedRun,
} from "../history/runs";
import { Link } from "../router/Link";
import "./History.css";

/** Saved live runs, newest first and grouped by day, like a chat list. Each opens in Compose. */
export default function History() {
  const available = historyAvailable();
  const [runs, setRuns] = useState<SavedRun[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!available) return;
    let current = true;
    const load = () =>
      listRuns()
        .then((all) => {
          if (current) setRuns(all);
        })
        .catch(() => {
          if (current) setFailed(true);
        });
    void load();
    const stop = onRunsChanged(() => void load());
    return () => {
      current = false;
      stop();
    };
  }, [available]);

  async function importFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    let count = 0;
    try {
      for (const file of Array.from(files)) {
        for (const run of parseSavedRuns(JSON.parse(await file.text()))) {
          await saveRun(run);
          count++;
        }
      }
      setNote(count === 1 ? "Imported 1 run." : `Imported ${count} runs.`);
    } catch (error) {
      const reason =
        error instanceof SyntaxError
          ? "The file isn't JSON."
          : error instanceof Error
            ? error.message
            : "";
      setNote(
        `${count > 0 ? `Imported ${count}, then stopped. ` : ""}${reason}`.trim(),
      );
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function remove(id: string) {
    setConfirming(null);
    try {
      await deleteRun(id);
      setNote("Run deleted.");
    } catch {
      setNote("That run couldn't be deleted.");
    }
  }

  const needle = query.trim().toLowerCase();
  const shown = (runs ?? []).filter(
    (run) =>
      needle === "" ||
      [run.topic, runMetreName(run), run.model.label, runModeLabel(run)]
        .join(" ")
        .toLowerCase()
        .includes(needle),
  );
  const groups = groupByDay(shown);

  return (
    <section className="screen history" aria-labelledby="screen-title">
      <div>
        <h1 id="screen-title">History</h1>
        <p className="screen-lead">
          Your live runs from Compose, saved when each one ends. They stay in
          this browser on this device; nothing is uploaded. Download a run to
          keep it elsewhere.
        </p>
      </div>

      {!available ? (
        <p className="history-empty">
          This browser can't save runs. Private windows often turn storage off.
        </p>
      ) : (
        <>
          <div className="history-tools">
            <div className="field">
              <label htmlFor="history-search">Search runs</label>
              <input
                id="history-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Topic, metre or model"
              />
            </div>
            <div className="history-tools__actions">
              <button
                type="button"
                className="button button--quiet"
                onClick={() => fileInput.current?.click()}
              >
                Import runs
              </button>
              <input
                ref={fileInput}
                type="file"
                accept="application/json,.json"
                multiple
                hidden
                onChange={(e) => void importFiles(e.target.files)}
              />
              {runs && runs.length > 0 ? (
                <button
                  type="button"
                  className="button button--quiet"
                  onClick={() =>
                    download(
                      runs,
                      `meru-runs-${new Date().toISOString().slice(0, 10)}.json`,
                    )
                  }
                >
                  Download all
                </button>
              ) : null}
            </div>
          </div>

          <p className="history-note" role="status">
            {note}
          </p>

          {failed ? (
            <p className="history-empty">Saved runs couldn't be read.</p>
          ) : runs === null ? null : runs.length === 0 ? (
            <p className="history-empty">
              No saved runs yet. Pick a live model in{" "}
              <Link to="/compose">Compose</Link>; each live run is saved here
              when it ends.
            </p>
          ) : groups.length === 0 ? (
            <p className="history-empty">No runs match “{query.trim()}”.</p>
          ) : (
            groups.map((group) => (
              <section
                key={group.label}
                className="history-group"
                aria-label={group.label}
              >
                <h2>{group.label}</h2>
                <ul className="history-list">
                  {group.runs.map((run) => (
                    <li key={run.id} className="history-run">
                      <Link
                        to={`/compose?run=${encodeURIComponent(run.id)}`}
                        className="history-run__open"
                        markCurrent={false}
                      >
                        <span className="history-run__topic">{run.topic}</span>
                        <span className="history-run__meta">
                          {runMetreName(run)} · {runModeLabel(run)} ·{" "}
                          {run.model.label} · {formatSavedAt(run.savedAt)}
                        </span>
                        <span className="history-run__result">
                          {runResult(run)}
                        </span>
                      </Link>
                      <div className="history-run__actions">
                        {confirming === run.id ? (
                          <>
                            <span>Delete this run?</span>
                            <button
                              type="button"
                              className="button button--quiet"
                              onClick={() => void remove(run.id)}
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              className="button button--quiet"
                              onClick={() => setConfirming(null)}
                            >
                              Keep
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="button button--quiet"
                              onClick={() => download(run, runFileName(run))}
                              aria-label={`Download the run “${run.topic}”`}
                            >
                              Download
                            </button>
                            <button
                              type="button"
                              className="button button--quiet"
                              onClick={() => setConfirming(run.id)}
                              aria-label={`Delete the run “${run.topic}”`}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </section>
  );
}

function download(data: unknown, name: string) {
  const blob = new Blob([`${JSON.stringify(data, null, 2)}\n`], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
