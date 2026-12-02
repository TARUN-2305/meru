// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { syllabify } from "../prosody";
import { MetreTrack } from "./MetreTrack";
import { yatiBreaks } from "./verse";

const MANDAKRANTA = "GGGGLLLLLGGLGGLGG";
const EDITED = syllabify("kaścit kāntāvirahaguruṇā adhikārāt pramattaḥ");

afterEach(() => {
  cleanup();
});

function syllableItems() {
  return screen.getAllByRole("gridcell");
}

describe("MetreTrack", () => {
  it("labels every syllable with its position, text and weight (HANDOFF §5.7)", () => {
    render(
      <MetreTrack
        label="Pāda 1"
        syllables={syllabify("dharmakṣetre kurukṣetre")}
      />,
    );
    const labels = syllableItems().map((li) => li.getAttribute("aria-label"));
    expect(labels[0]).toBe("syllable 1, dhar, guru");
    expect(labels[4]).toBe("syllable 5, ku, laghu");
    // Phonological split, as in HANDOFF §4.4: "dhar mak ṣet re ku ruk ṣet re".
    expect(labels[7]).toBe("syllable 8, re, guru, pāda end, counts as guru");
  });

  it("marks the mismatch and says what the syllable should be", () => {
    render(
      <MetreTrack label="Pāda 1" syllables={EDITED} required={MANDAKRANTA} />,
    );
    const items = syllableItems();
    const flagged = items.filter((li) => li.dataset.mismatch);
    expect(flagged).toHaveLength(1);
    expect(flagged[0].getAttribute("aria-label")).toBe(
      "syllable 11, a, laghu, should be guru",
    );
  });

  it("gives the pattern as text for screen readers", () => {
    render(
      <MetreTrack label="Pāda 1" syllables={EDITED} required={MANDAKRANTA} />,
    );
    const grid = screen.getByRole("grid", { name: "Pāda 1" });
    const description = document.getElementById(
      grid.getAttribute("aria-describedby") ?? "",
    );
    expect(description?.textContent).toContain(
      "Required G G G G L L L L L G G L G G L G G. Found G G G G L L L L L G L L G G L G G.",
    );
  });

  it("never flags the pāda-final syllable or a free '?' slot", () => {
    // Pāda 4 of the Gītā verse ends in a light syllable ("ya") and has free slots 1-4.
    render(
      <MetreTrack
        label="Pāda 4"
        syllables={syllabify("kim akurvata sañjaya")}
        required="????LGL?"
      />,
    );
    expect(syllableItems().filter((li) => li.dataset.mismatch)).toHaveLength(0);
  });

  it("is one tab stop, with arrow keys, Home and End moving between syllables", () => {
    render(
      <MetreTrack label="Pāda 1" syllables={EDITED} required={MANDAKRANTA} />,
    );
    const items = syllableItems();
    expect(items.filter((li) => li.tabIndex === 0)).toHaveLength(1);

    items[0].focus();
    const list = screen.getByRole("grid");
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(list, { key: "End" });
    expect(document.activeElement).toBe(items[16]);
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(document.activeElement).toBe(items[16]);
    fireEvent.keyDown(list, { key: "Home" });
    expect(document.activeElement).toBe(items[0]);
    expect(items[0].tabIndex).toBe(0);
    expect(items[16].tabIndex).toBe(-1);
  });

  it("aligns columns when a syllable is missing: a ghost slot stands in its place", () => {
    render(
      <MetreTrack
        label="Pāda 1"
        syllables={syllabify("kaścit kāntāvirahaguruṇā dhikārāt pramattaḥ")}
        required={MANDAKRANTA}
      />,
    );
    const labels = syllableItems().map((c) => c.getAttribute("aria-label"));
    expect(labels).toHaveLength(17);
    expect(labels[10]).toBe("missing syllable at position 11, needs guru");
    expect(labels[11]).toBe("syllable 11, dhi, laghu");
  });

  it("strikes an extra syllable", () => {
    render(
      <MetreTrack
        label="Pāda 3"
        syllables={syllabify("māmakāḥ pāṇḍavāś caiva hi")}
        required="????LGG?"
      />,
    );
    const extra = syllableItems().filter((c) =>
      c.getAttribute("aria-label")?.includes("extra syllable"),
    );
    expect(extra).toHaveLength(1);
    expect(extra[0].getAttribute("aria-label")).toBe(
      // The edit appended "hi", and the alignment finds exactly that.
      "syllable 9, hi, laghu, extra syllable, remove it, pāda end, counts as guru",
    );
  });

  it("hides found marks the scan has not reached yet", () => {
    render(
      <MetreTrack
        label="Pāda 1"
        syllables={EDITED}
        required={MANDAKRANTA}
        scanProgress={5}
      />,
    );
    const items = syllableItems();
    expect(items.filter((c) => c.dataset.unscanned)).toHaveLength(12);
    expect(items[4].dataset.sounding).toBe("true");
  });

  it("puts a caesura gap after each yati segment except the last", () => {
    render(
      <MetreTrack
        label="Pāda 1"
        syllables={syllabify("kaścit kāntāvirahaguruṇā svādhikārāt pramattaḥ")}
        yati={[4, 6, 7]}
      />,
    );
    const gaps = syllableItems().flatMap((li, i) =>
      li.dataset.yati ? [i] : [],
    );
    expect(gaps).toEqual([3, 9]);
  });
});

describe("yatiBreaks", () => {
  it("handles missing yati", () => {
    expect([...yatiBreaks(undefined)]).toEqual([]);
    expect([...yatiBreaks([12, 7])]).toEqual([11]);
  });
});
