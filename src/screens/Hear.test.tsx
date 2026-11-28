// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Hear from "./Hear";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Tap times for a beat pattern: one beat = `unit` ms. */
function tapTimes(beats: number[], unit = 250): number[] {
  const times = [1000];
  for (const beat of beats) times.push(times[times.length - 1] + beat * unit);
  return times;
}

function tapPad() {
  return screen.getByRole("button", { name: "Tap or press Space" });
}

describe("Hear", () => {
  it("shows Bhagavad Gītā 1.1: four pādas, 32 syllables", () => {
    render(<Hear />);
    expect(screen.getAllByRole("grid")).toHaveLength(4);
    expect(screen.getAllByRole("gridcell")).toHaveLength(32);
    expect(
      screen.getByText("Bhagavad Gītā 1.1 · Anuṣṭubh (śloka)"),
    ).toBeTruthy();
  });

  it("switches to Meghadūta 1.1", () => {
    render(<Hear />);
    fireEvent.click(screen.getByLabelText("Meghadūta 1.1"));
    expect(screen.getAllByRole("gridcell")).toHaveLength(68);
    expect(
      screen.getByText("Kālidāsa, Meghadūta 1.1 · mandākrāntā"),
    ).toBeTruthy();
  });

  it("toggles Play rhythm and Stop, and never plays on load", () => {
    render(<Hear />);
    const play = screen.getByRole("button", { name: "Play rhythm" });
    fireEvent.click(play);
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(screen.getByRole("button", { name: "Play rhythm" })).toBeTruthy();
  });

  it("scores a tapped pāda and names its row in the prastāra", () => {
    render(<Hear />);
    fireEvent.click(screen.getByRole("button", { name: "Tap along" }));
    const now = vi.spyOn(performance, "now");
    // Pāda 1 is G G G G L G G G: gaps of 2, 2, 2, 2, 1, 2, 2 beats.
    for (const time of tapTimes([2, 2, 2, 2, 1, 2, 2])) {
      now.mockReturnValue(time);
      fireEvent.keyDown(tapPad(), { key: " " });
    }
    const result = screen.getByRole("status");
    expect(result.textContent).toContain(
      "You matched 8 of 8 syllables in pāda 1.",
    );
    expect(result.textContent).toContain("is row 17 of 256 in the prastāra");
    expect(
      screen
        .getByRole("link", { name: "See how the row is found" })
        .getAttribute("href"),
    ).toBe("/count?pattern=GGGGLGGG");
    expect(document.activeElement?.textContent).toBe(
      "You matched 8 of 8 syllables in pāda 1.",
    );
  });

  it("marks the syllable a tap got wrong", () => {
    render(<Hear />);
    fireEvent.click(screen.getByRole("button", { name: "Tap along" }));
    const now = vi.spyOn(performance, "now");
    // Syllable 5 tapped long instead of short: G G G G G G G G.
    for (const time of tapTimes([2, 2, 2, 2, 2, 2, 1])) {
      now.mockReturnValue(time);
      fireEvent.keyDown(tapPad(), { key: " " });
    }
    const missed = screen
      .getAllByRole("gridcell")
      .filter((cell) =>
        cell.getAttribute("aria-label")?.includes("your tap missed"),
      );
    expect(missed.map((cell) => cell.getAttribute("aria-label"))).toEqual([
      "syllable 5, ku, laghu, your tap missed",
      "syllable 7, ṣet, guru, your tap missed",
    ]);
  });

  it("starts at rest, with nothing animating, when reduced motion is on", () => {
    vi.stubGlobal(
      "matchMedia",
      (query: string) =>
        ({
          matches: query.includes("reduce"),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    const { container } = render(<Hear />);
    expect(container.querySelector(".leaf")?.getAttribute("data-moment")).toBe(
      "rest",
    );
    expect(
      [...container.querySelectorAll(".syl")].every(
        (cell) => cell.getAttribute("data-ink") === "inked",
      ),
    ).toBe(true);
  });
});
