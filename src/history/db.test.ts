import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearRuns,
  deleteRun,
  getRun,
  listRuns,
  onRunsChanged,
  saveRun,
} from "./db";
import type { SavedRun } from "./runs";

const run = (id: string, savedAt: string) =>
  ({
    version: 1,
    id,
    savedAt,
    choice: "pingala",
    metre: "mandakranta",
    topic: "t",
    maxRounds: 5,
    model: { id: "m", label: "M" },
    sides: {},
  }) as SavedRun;

beforeEach(async () => {
  await clearRuns();
});

describe("saved runs in IndexedDB", () => {
  it("saves, lists newest first, gets and deletes", async () => {
    await saveRun(run("a", "2026-12-01T10:00:00Z"));
    await saveRun(run("b", "2026-12-08T10:00:00Z"));
    expect((await listRuns()).map((r) => r.id)).toEqual(["b", "a"]);
    expect((await getRun("a"))?.savedAt).toBe("2026-12-01T10:00:00Z");
    await deleteRun("a");
    expect((await listRuns()).map((r) => r.id)).toEqual(["b"]);
    expect(await getRun("a")).toBeUndefined();
  });

  it("replaces a run saved again under the same id", async () => {
    await saveRun(run("a", "2026-12-01T10:00:00Z"));
    await saveRun({ ...run("a", "2026-12-01T10:00:00Z"), topic: "new" });
    const all = await listRuns();
    expect(all).toHaveLength(1);
    expect(all[0].topic).toBe("new");
  });

  it("tells listeners after a change", async () => {
    const listener = vi.fn<() => void>();
    const stop = onRunsChanged(listener);
    await saveRun(run("a", "2026-12-01T10:00:00Z"));
    await deleteRun("a");
    stop();
    await saveRun(run("b", "2026-12-01T10:00:00Z"));
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
