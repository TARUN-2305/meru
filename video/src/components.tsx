import type { CSSProperties, ReactNode } from "react";
import {
  AbsoluteFill,
  Easing,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { C, UI, VERSE } from "./theme";

export const ease = Easing.bezier(0.16, 1, 0.3, 1);

export function fade(frame: number, from: number, to: number) {
  return interpolate(frame, [from, to], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
}

/** Indigo ground with a soft lamplight pool and slow-drifting leaf fibres. */
export function Background({ glow = 0.6, glowAt = "50% 55%" }: { glow?: number; glowAt?: string }) {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: C.nila, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 55% 45% at ${glowAt}, rgba(232,169,58,${0.16 * glow}), rgba(232,169,58,0) 70%)`,
        }}
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: -200,
            right: -200,
            top: 160 + i * 190,
            height: 1,
            background: `linear-gradient(90deg, transparent, rgba(239,230,204,0.05), transparent)`,
            transform: `translateX(${Math.sin((frame + i * 40) / 90) * 60}px)`,
          }}
        />
      ))}
    </AbsoluteFill>
  );
}

/** Words rise into place one after another. */
export function Kinetic({
  text,
  delay = 0,
  size = 72,
  font = VERSE,
  color = C.patra,
  stagger = 4,
  style,
}: {
  text: string;
  delay?: number;
  size?: number;
  font?: string;
  color?: string;
  stagger?: number;
  style?: CSSProperties;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <div style={{ fontFamily: font, fontSize: size, color, lineHeight: 1.15, ...style }}>
      {text.split(" ").map((word, i) => {
        const p = spring({ frame: frame - delay - i * stagger, fps, config: { damping: 200, mass: 0.6 } });
        return (
          <span key={i} style={{ display: "inline-block", overflow: "hidden", verticalAlign: "top", marginRight: "0.25em" }}>
            <span style={{ display: "inline-block", transform: `translateY(${(1 - p) * 110}%)`, opacity: p }}>{word}</span>
          </span>
        );
      })}
    </div>
  );
}

export function Chip({ children, tone = "outline", style }: { children: ReactNode; tone?: "outline" | "lac" | "raised" | "yellow"; style?: CSSProperties }) {
  const tones: Record<string, CSSProperties> = {
    outline: { border: `2px solid ${C.patra}`, color: C.patra },
    lac: { background: C.laksha, border: `2px solid ${C.laksha}`, color: C.patra },
    raised: { background: C.nilaRaised, border: `2px solid ${C.nilaRaised}`, color: C.patra },
    yellow: { background: C.haritala, border: `2px solid ${C.haritala}`, color: C.kajal },
  };
  return (
    <span
      style={{
        display: "inline-block",
        padding: "8px 22px",
        borderRadius: 999,
        fontFamily: UI,
        fontWeight: 600,
        fontSize: 26,
        ...tones[tone],
        ...style,
      }}
    >
      {children}
    </span>
  );
}

/** "01 Hear" with a rule that draws in. */
export function FeatureTitle({ index, title, line, delay = 0 }: { index: string; title: string; line: string; delay?: number }) {
  const frame = useCurrentFrame();
  const p = fade(frame, delay, delay + 18);
  return (
    <div style={{ position: "absolute", left: 110, top: 90, width: 470 }}>
      <div style={{ fontFamily: UI, fontWeight: 600, fontSize: 24, color: C.haritala, opacity: p, letterSpacing: 1 }}>{index}</div>
      <Kinetic text={title} delay={delay + 2} size={92} />
      <div style={{ height: 3, width: 140 * p, background: C.haritala, margin: "18px 0 22px" }} />
      <Kinetic text={line} delay={delay + 10} size={30} font={UI} color={C.patraMuted} stagger={2} style={{ lineHeight: 1.4 }} />
    </div>
  );
}

export interface Segment {
  /** Seconds in the source capture. */
  from: number;
  to: number;
  rate?: number;
}

/** Plays segments of a capture back to back, each at its own speed. Returns the total length in frames. */
export function clipLength(segments: readonly Segment[], fps = 30) {
  return segments.reduce((n, seg) => n + Math.round(((seg.to - seg.from) / (seg.rate ?? 1)) * fps), 0);
}

export function Clip({ src, segments }: { src: string; segments: readonly Segment[] }) {
  const { fps } = useVideoConfig();
  let at = 0;
  return (
    <>
      {segments.map((seg, i) => {
        const rate = seg.rate ?? 1;
        const dur = Math.round(((seg.to - seg.from) / rate) * fps);
        const from = at;
        at += dur;
        return (
          <Sequence key={i} from={from} durationInFrames={dur} layout="none">
            <OffthreadVideo
              src={staticFile(`captures/${src}.webm`)}
              trimBefore={Math.round(seg.from * fps)}
              playbackRate={rate}
              muted
              style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
            />
          </Sequence>
        );
      })}
    </>
  );
}

/** A floating app window that swings in from a slight 3D tilt and settles, with a slow push-in after. */
export function DeviceFrame({
  children,
  width = 1240,
  x = 600,
  y = 130,
  delay = 0,
  push = 0.04,
  from = "right",
}: {
  children: ReactNode;
  width?: number;
  x?: number;
  y?: number;
  delay?: number;
  push?: number;
  from?: "right" | "left" | "below";
}) {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 18, mass: 0.9, stiffness: 90 } });
  const scale = 1 + push * (frame / durationInFrames);
  const rot = from === "below" ? `rotateX(${(1 - p) * 18}deg)` : `rotateY(${(1 - p) * (from === "right" ? -22 : 22)}deg)`;
  const shift = from === "below" ? `translateY(${(1 - p) * 220}px)` : `translateX(${(1 - p) * (from === "right" ? 260 : -260)}px)`;
  const height = (width * 9) / 16;
  return (
    <div style={{ position: "absolute", left: x, top: y, width, height: height + 44, perspective: 1600 }}>
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: `${shift} ${rot} scale(${scale})`,
          transformOrigin: "50% 50%",
          opacity: Math.min(1, p * 1.4),
          borderRadius: 18,
          overflow: "hidden",
          background: C.nilaRaised,
          boxShadow: "0 1px 0 rgba(255,255,255,.18) inset, 0 40px 90px rgba(0,0,0,.55)",
          border: `1px solid rgba(239,230,204,0.16)`,
        }}
      >
        <div style={{ height: 44, display: "flex", alignItems: "center", gap: 10, padding: "0 18px" }}>
          {[C.hingula, C.haritala, C.tala].map((c) => (
            <span key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c, opacity: 0.85 }} />
          ))}
          <span style={{ marginLeft: 16, fontFamily: UI, fontSize: 16, color: C.patraMuted }}>Meru · running locally</span>
        </div>
        <div style={{ width: "100%", height }}>{children}</div>
      </div>
    </div>
  );
}

/** A label that slides in beside the window, with a lead line. */
export function Callout({ children, x, y, delay, align = "left", width = 470 }: { children: ReactNode; x: number; y: number; delay: number; align?: "left" | "right"; width?: number }) {
  const frame = useCurrentFrame();
  const p = fade(frame, delay, delay + 14);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width,
        opacity: p,
        transform: `translateX(${(1 - p) * (align === "left" ? -40 : 40)}px)`,
        borderLeft: align === "left" ? `4px solid ${C.haritala}` : undefined,
        borderRight: align === "right" ? `4px solid ${C.haritala}` : undefined,
        padding: "6px 20px",
        textAlign: align,
        fontFamily: UI,
        fontSize: 28,
        lineHeight: 1.4,
        color: C.patra,
      }}
    >
      {children}
    </div>
  );
}

/** A number that counts up. */
export function CountUp({ to, from = 0, start, dur = 30, format = (n: number) => Math.round(n).toLocaleString("en-IN") }: { to: number; from?: number; start: number; dur?: number; format?: (n: number) => string }) {
  const frame = useCurrentFrame();
  const v = interpolate(frame, [start, start + dur], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  return <>{format(v)}</>;
}

/** Weight glyphs. */
export const GLYPH = { L: "।", G: "ऽ" } as const;
