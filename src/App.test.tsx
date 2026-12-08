// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { HEAR_TITLE } from "./screens/Hear";

function heading(): string {
  return screen.getByRole("heading", { level: 1 }).textContent ?? "";
}

describe("App shell", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/");
    // jsdom does not implement scrolling.
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows the top-bar links: HANDOFF §6 plus History", () => {
    render(<App />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    const labels = Array.from(nav.querySelectorAll("a")).map(
      (link) => link.textContent,
    );
    expect(labels).toEqual(["Hear", "Count", "Compose", "History", "Evidence"]);
  });

  it("starts on Hear and marks it as the current page", () => {
    render(<App />);
    expect(heading()).toBe(HEAR_TITLE);
    expect(
      screen.getByRole("link", { name: "Hear" }).getAttribute("aria-current"),
    ).toBe("page");
    expect(document.title).toBe("Hear · Meru");
  });

  it("navigates without a reload and moves focus to the content", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("link", { name: "Count" }));
    expect(heading()).toBe("Count");
    expect(window.location.pathname).toBe("/count");
    expect(document.activeElement?.id).toBe("main");
  });

  it("follows back and forward (popstate)", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("link", { name: "Compose" }));
    expect(heading()).toBe("Compose");
    // What the browser does on Back: the URL changes first, then popstate fires.
    act(() => {
      window.history.replaceState(null, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(heading()).toBe(HEAR_TITLE);
  });

  it("reaches the Meru triangle from Count", () => {
    window.history.replaceState(null, "", "/count");
    render(<App />);
    fireEvent.click(
      screen.getByRole("link", {
        name: "See the patterns counted as a triangle: the meru",
      }),
    );
    expect(heading()).toBe("Meru");
  });

  it("shows a not-found page for unknown paths", () => {
    window.history.replaceState(null, "", "/nowhere");
    render(<App />);
    expect(heading()).toBe("Page not found");
    expect(screen.getByText("There is no page at /nowhere.")).toBeTruthy();
  });
});
