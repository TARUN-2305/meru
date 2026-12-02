// The timeline: twelve scenes cut on the score's bar grid (theme.ts CUTS), each fading in over its first frames.
import type { ComponentType } from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { fade } from "./components";
import { ColdOpen, Compose, Count, EndCard, Evidence, Hear, Hero, Loop, Meru, Montage, Problem, Research } from "./scenes";
import { C, CUTS, s } from "./theme";

const SCENES: [keyof typeof CUTS, ComponentType][] = [
  ["cold", ColdOpen],
  ["hero", Hero],
  ["problem", Problem],
  ["loop", Loop],
  ["hear", Hear],
  ["compose", Compose],
  ["count", Count],
  ["meru", Meru],
  ["evidence", Evidence],
  ["research", Research],
  ["montage", Montage],
  ["end", EndCard],
];

function FadeIn({ children, frames = 8 }: { children: React.ReactNode; frames?: number }) {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: frames ? fade(frame, 0, frames) : 1 }}>{children}</AbsoluteFill>;
}

export function MeruLaunch() {
  const keys = Object.keys(CUTS) as (keyof typeof CUTS)[];
  return (
    <AbsoluteFill style={{ background: C.nila }}>
      {SCENES.map(([key, Scene], i) => {
        const start = s(CUTS[key]);
        const end = s(CUTS[keys[keys.indexOf(key) + 1]]);
        return (
          <Sequence key={key} from={start} durationInFrames={end - start} name={key}>
            <FadeIn frames={i === 0 || key === "montage" ? 0 : 8}>
              <Scene />
            </FadeIn>
          </Sequence>
        );
      })}
      <Audio src={staticFile("score.wav")} />
    </AbsoluteFill>
  );
}
