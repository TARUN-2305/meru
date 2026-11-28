import { describe, expect, it } from "vitest";
import { OnsetGate } from "./onset";

/** Feeds RMS frames 16 ms apart; returns the times of detected onsets. */
function run(gate: OnsetGate, frames: number[]): number[] {
  return frames.flatMap((rms, i) => (gate.feed(rms, i * 16) ? [i * 16] : []));
}

describe("OnsetGate", () => {
  it("fires once per clap above the noise floor", () => {
    const quiet = Array(30).fill(0.01);
    const clap = [0.3, 0.2, 0.1, 0.04, 0.02];
    const onsets = run(new OnsetGate(), [
      ...quiet,
      ...clap,
      ...quiet,
      ...clap,
      ...quiet,
    ]);
    expect(onsets).toEqual([30 * 16, (30 + 5 + 30) * 16]);
  });

  it("ignores a second peak inside the refractory window", () => {
    const quiet = Array(30).fill(0.01);
    const doubleClap = [0.3, 0.01, 0.3, 0.01];
    expect(
      run(new OnsetGate(), [...quiet, ...doubleClap, ...quiet]),
    ).toHaveLength(1);
  });

  it("adapts to a noisy room", () => {
    const noisy = Array(60).fill(0.08);
    const clap = [0.6, 0.3, 0.1];
    const onsets = run(new OnsetGate(), [...noisy, ...clap, ...noisy]);
    expect(onsets).toEqual([60 * 16]);
  });
});
