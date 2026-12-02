// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Compose from "./Compose";

const files = import.meta.glob<unknown>("../../public/traces/*.json", {
  eager: true,
  import: "default",
});

beforeEach(() => {
  // Serve public/traces as the dev server would.
  vi.stubGlobal("fetch", (url: string) => {
    const name = String(url).split("/traces/")[1];
    const body = files[`../../public/traces/${name}`];
    return Promise.resolve({
      ok: body !== undefined,
      status: body === undefined ? 404 : 200,
      json: () => Promise.resolve(body),
    });
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function composeVerse() {
  const button = await screen.findByRole("button", { name: "Compose verse" });
  await waitFor(() => expect(button.hasAttribute("disabled")).toBe(false));
  fireEvent.click(button);
}

describe("Compose", () => {
  it("replays LLM + Piṅgala until every pāda fits, with a pothi of rounds", async () => {
    render(<Compose replaySpeed={0} />);
    await composeVerse();
    expect(
      await screen.findByText("Every pāda fits after 3 rounds."),
    ).toBeTruthy();
    expect(screen.getByText("Round 3 of 5 · fits")).toBeTruthy();
    expect(screen.getAllByText("synthetic data").length).toBeGreaterThan(0);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual([
      "Round 13 fixes",
      "Round 21 fix",
      "Round 3fits",
    ]);
    expect(
      screen.getByText(/AI translation, not checked by a Sanskritist/),
    ).toBeTruthy();
  });

  it("flips back through the rounds with the arrow keys", async () => {
    render(<Compose replaySpeed={0} />);
    await composeVerse();
    await screen.findByText("Every pāda fits after 3 rounds.");
    const tablist = screen.getByRole("tablist");
    fireEvent.keyDown(tablist, { key: "ArrowLeft" });
    expect(screen.getByText("Round 2 of 5 · 1 fix")).toBeTruthy();
    fireEvent.keyDown(tablist, { key: "Home" });
    expect(screen.getByText("Round 1 of 5 · 3 fixes")).toBeTruthy();
    expect(document.activeElement?.textContent).toContain("Round 1");

    // Round 1 shows a ghost slot for the missing syllable in pāda 3 and Piṅgala's feedback.
    expect(
      screen
        .getAllByRole("gridcell")
        .some((c) =>
          c.getAttribute("aria-label")?.startsWith("missing syllable"),
        ),
    ).toBe(true);
    fireEvent.click(
      screen.getByRole("button", { name: "Show what Piṅgala sent back" }),
    );
    const sent = screen.getByRole("region", {
      name: "What Piṅgala sent back after round 1",
    });
    expect(sent.textContent).toContain('Fix syllable 11 "a"');
    expect(sent.textContent).toContain("It has 16 syllables but needs 17.");
  });

  it("marks locked pādas", async () => {
    render(<Compose replaySpeed={0} />);
    await composeVerse();
    await screen.findByText("Every pāda fits after 3 rounds.");
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "Home" });
    const panel = screen.getByRole("tabpanel");
    expect(within(panel).getAllByRole("grid", { name: /locked/ })).toHaveLength(
      1,
    );
  });

  it("runs LLM alone for one draft", async () => {
    render(<Compose replaySpeed={0} />);
    fireEvent.click(await screen.findByLabelText("LLM alone"));
    await composeVerse();
    expect(
      await screen.findByText(
        "One draft and no corrections: 1 of 4 pādas fit.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("runs both side by side, with the race", async () => {
    render(<Compose replaySpeed={0} />);
    fireEvent.click(await screen.findByLabelText("Side by side"));
    await composeVerse();
    await screen.findByText("Every pāda fits after 3 rounds.");
    expect(screen.getByRole("heading", { name: "LLM alone" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "LLM + Piṅgala" })).toBeTruthy();
    expect(screen.getByText("68 of 68")).toBeTruthy();
  });

  it("says when a metre has no recorded run", async () => {
    render(<Compose replaySpeed={0} />);
    const select = await screen.findByLabelText("Metre");
    fireEvent.change(select, { target: { value: "sragdhara" } });
    await waitFor(() =>
      expect(
        screen.getByText(/No recorded run for sragdharā yet/),
      ).toBeTruthy(),
    );
    expect(
      screen
        .getByRole("button", { name: "Compose verse" })
        .hasAttribute("disabled"),
    ).toBe(true);
  });
});
