// @vitest-environment jsdom
import "fake-indexeddb/auto";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { LoopState } from "../agent/loop";
import { clearRuns, listRuns, saveRun } from "../history/db";
import type { SavedRun } from "../history/runs";
import History from "./History";

function run(id: string, topic: string, savedAt: Date): SavedRun {
  const state = {
    phase: "done",
    endReason: "fit",
    rounds: [{ fitSyllables: 68, totalSyllables: 68 }],
    best: 0,
  } as unknown as LoopState;
  return {
    version: 1,
    id,
    savedAt: savedAt.toISOString(),
    choice: "pingala",
    metre: "mandakranta",
    topic,
    maxRounds: 5,
    model: { id: "gemini-flash-lite", label: "Gemini 3.5 Flash-Lite" },
    sides: { pingala: { state, trace: { turns: [] } as never } },
  };
}

beforeEach(async () => {
  window.history.replaceState(null, "", "/history");
  await clearRuns();
});

afterEach(() => cleanup());

describe("History", () => {
  it("says how runs get here when there are none", async () => {
    render(<History />);
    expect(await screen.findByText(/No saved runs yet/)).toBeTruthy();
  });

  it("lists runs by day, newest first, each opening in Compose", async () => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 86_400_000);
    await saveRun(run("old", "Rain on the lake", yesterday));
    await saveRun(run("new", "A lamp lit at dusk", now));
    render(<History />);
    const today = await screen.findByRole("region", { name: "Today" });
    const link = within(today).getByRole("link", {
      name: /A lamp lit at dusk/,
    });
    expect(link.getAttribute("href")).toBe("/compose?run=new");
    expect(link.textContent).toContain("mandākrāntā · LLM + Piṅgala");
    expect(link.textContent).toContain("Fits after 1 round");
    expect(
      within(screen.getByRole("region", { name: "Yesterday" })).getByText(
        "Rain on the lake",
      ),
    ).toBeTruthy();
  });

  it("filters by search and deletes after a confirmation", async () => {
    await saveRun(run("a", "Rain on the lake", new Date()));
    await saveRun(run("b", "A lamp lit at dusk", new Date()));
    render(<History />);
    await screen.findByText("Rain on the lake");

    fireEvent.change(screen.getByLabelText("Search runs"), {
      target: { value: "lamp" },
    });
    expect(screen.queryByText("Rain on the lake")).toBeNull();
    fireEvent.change(screen.getByLabelText("Search runs"), {
      target: { value: "" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Delete the run “Rain on the lake”" }),
    );
    expect(screen.getByText("Delete this run?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() =>
      expect(screen.queryByText("Rain on the lake")).toBeNull(),
    );
    expect((await listRuns()).map((r) => r.id)).toEqual(["b"]);
  });
});
