import { AbsoluteFill, Easing, Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Background, Callout, Chip, Clip, CountUp, DeviceFrame, FeatureTitle, GLYPH, Kinetic, clipLength, ease, fade } from "./components";
import pilot from "./data/pilot.json";
import { Mountain3D, Pothi3D } from "./three";
import { BPM, C, FPS, UI, VERSE } from "./theme";

const BEAT = (60 / BPM) * FPS; // 18.75 frames

// ---------- 1. Cold open: a leaf incised in rhythm, on the score's own tones ----------

const PADA = [
  ["dhar", "G"],
  ["ma", "G"],
  ["kṣe", "G"],
  ["tre", "G"],
  ["ku", "L"],
  ["ruk", "G"],
  ["ṣe", "G"],
  ["tre", "G"],
] as const;

export function ColdOpen() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  let at = 1.25 * FPS; // the score's first tone
  const times = PADA.map(([, w]) => {
    const t = at;
    at += w === "G" ? BEAT : BEAT / 2;
    return t;
  });
  const active = times.findLastIndex((t) => frame >= t);
  const out = 1 - fade(frame, 200, 225);
  const grow = spring({ frame: frame + 8, fps, config: { damping: 20 } });
  return (
    <AbsoluteFill style={{ opacity: out }}>
      <Background glow={0.9} />
      <div style={{ position: "absolute", top: 210, width: "100%", textAlign: "center" }}>
        <Kinetic text="Every Sanskrit verse is a rhythm" delay={-40} size={78} style={{ justifyContent: "center" }} />
        <div style={{ height: 14 }} />
        <Kinetic text="of light and heavy syllables." delay={150} size={44} font={UI} color={C.patraMuted} stagger={3} />
      </div>
      <div
        style={{
          position: "absolute",
          left: 960 - 760,
          top: 470,
          width: 1520,
          height: 260,
          borderRadius: "130px / 50%",
          background: `linear-gradient(180deg, rgba(255,255,255,.06), rgba(0,0,0,.04)), ${C.tala}`,
          border: `2px solid ${C.talaEdge}`,
          boxShadow: "0 1px 0 rgba(255,255,255,.25) inset, 0 30px 60px rgba(0,0,0,.4)",
          transform: `scaleX(${0.4 + 0.6 * grow})`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 34,
        }}
      >
        {[96, 1424].map((x) => (
          <span key={x} style={{ position: "absolute", left: x, top: 122, width: 16, height: 16, borderRadius: 8, background: C.nila, border: `2px solid ${C.talaEdge}` }} />
        ))}
        {PADA.map(([syl, w], i) => {
          const p = spring({ frame: frame - times[i], fps, config: { damping: 12, stiffness: 180 } });
          const lit = i === active && frame < at + 10;
          return (
            <div key={i} style={{ display: "grid", justifyItems: "center", gap: 6, position: "relative" }}>
              <span style={{ fontFamily: VERSE, fontSize: 58, color: C.laksha, opacity: p, transform: `scale(${1.6 - 0.6 * p})` }}>{GLYPH[w]}</span>
              <span
                style={{
                  width: w === "G" ? 74 : 37,
                  height: 6,
                  borderRadius: 3,
                  background: C.kajal,
                  opacity: 0.25 + 0.75 * p,
                }}
              />
              <span
                style={{
                  fontFamily: VERSE,
                  fontSize: 76,
                  color: C.kajal,
                  opacity: 0.18 + 0.82 * p,
                  textShadow: "0 1px 0 rgba(255,255,255,.35)",
                  padding: "0 10px",
                  borderRadius: 10,
                  background: lit ? "rgba(232,169,58,.55)" : "transparent",
                }}
              >
                {syl}
              </span>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", top: 770, width: "100%", textAlign: "center", fontFamily: UI, fontSize: 26, color: C.patraMuted, opacity: fade(frame, 60, 80) }}>
        Bhagavad Gītā 1.1 · ऽ guru, two beats · । laghu, one beat
      </div>
    </AbsoluteFill>
  );
}

// ---------- 2. Hero: the pothi in 3D, then the name ----------

export function Hero() {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Pothi3D />
      <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(30,36,69,.85) 0%, rgba(30,36,69,0) 45%)", opacity: fade(frame, 90, 120) }} />
      <div style={{ position: "absolute", left: 120, top: 330 }}>
        <Kinetic text="Meru" delay={96} size={210} />
        <Kinetic text="The poet and the prosodist" delay={112} size={46} font={VERSE} color={C.tala} stagger={3} style={{ fontStyle: "italic" }} />
        <div style={{ height: 22 }} />
        <Kinetic text="An LLM writes Sanskrit verse. Piṅgala's rules check every syllable." delay={128} size={28} font={UI} color={C.patraMuted} stagger={2} style={{ width: 640, lineHeight: 1.45 }} />
      </div>
    </AbsoluteFill>
  );
}

// ---------- 3. The problem ----------

export function Problem() {
  const frame = useCurrentFrame();
  const models = pilot.scansion;
  return (
    <AbsoluteFill>
      <Background glow={0.4} glowAt="75% 50%" />
      <div style={{ position: "absolute", left: 120, top: 250, width: 720 }}>
        <Kinetic text="Language models write fluent Sanskrit." delay={4} size={62} />
        <div style={{ height: 26 }} />
        <Kinetic text="They can't count its syllables." delay={36} size={62} color={C.haritala} />
        <div style={{ marginTop: 60, opacity: fade(frame, 120, 140), fontFamily: UI, fontSize: 26, color: C.patraMuted, lineHeight: 1.5 }}>
          <span style={{ fontFamily: VERSE, fontSize: 54, color: C.patra }}>31%</span>
          <span style={{ marginLeft: 16 }}>of GPT-4o's anuṣṭubh verses were fully metrical</span>
          <br />
          <span style={{ fontSize: 20 }}>Chandomitra benchmark, with one example in the prompt</span>
        </div>
      </div>
      <div style={{ position: "absolute", left: 1000, top: 270, width: 800 }}>
        <div style={{ fontFamily: UI, fontWeight: 600, fontSize: 26, color: C.patra, opacity: fade(frame, 50, 64) }}>Syllable weights read correctly, rules given</div>
        {models.map((m, i) => {
          const p = interpolate(frame, [64 + i * 8, 110 + i * 8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
          return (
            <div key={m.model} style={{ marginTop: 34, opacity: Math.min(1, p * 3) }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontFamily: UI, fontSize: 24, color: C.patraMuted }}>
                <span>{m.model}</span>
                <span style={{ color: C.patra, fontFamily: VERSE, fontSize: 32 }}>{Math.round(m.accuracy * 100 * p)}%</span>
              </div>
              <div style={{ height: 16, marginTop: 8, borderRadius: 8, background: C.nilaRaised }}>
                <div style={{ height: "100%", width: `${m.accuracy * 100 * p}%`, borderRadius: 8, background: C.tala }} />
              </div>
            </div>
          );
        })}
        <div style={{ marginTop: 30, fontFamily: UI, fontSize: 20, color: C.patraMuted, opacity: fade(frame, 130, 150) }}>
          Meru pilot, December 2026 · 8 verified verses per model
        </div>
      </div>
    </AbsoluteFill>
  );
}

// ---------- 4. The loop ----------

export function Loop() {
  const frame = useCurrentFrame();
  const nodes = [
    { x: 330, title: "The scribe", line: "an LLM drafts four pādas", color: C.kajal },
    { x: 960, title: "Piṅgala", line: "scans every syllable", color: C.laksha },
    { x: 1590, title: "The fixes", line: "sent back, syllable by syllable", color: C.hingula },
  ];
  const draw = interpolate(frame, [20, 80], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
  const loopPath = "M 1590 610 C 1590 860, 330 860, 330 610";
  const dot = interpolate(frame, [70, 140], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.quad) });
  return (
    <AbsoluteFill>
      <Background glow={0.5} />
      <div style={{ position: "absolute", top: 150, width: "100%", textAlign: "center" }}>
        <Kinetic text="Meru closes the loop." delay={0} size={76} />
      </div>
      <svg width={1920} height={1080} style={{ position: "absolute" }}>
        <path d="M 470 520 L 820 520 M 1100 520 L 1450 520" stroke={C.haritala} strokeWidth={4} fill="none" strokeDasharray="1000" strokeDashoffset={1000 * draw} />
        <path id="loop" d={loopPath} stroke={C.hingula} strokeWidth={4} fill="none" strokeDasharray="1600" strokeDashoffset={1600 * draw} />
        {dot > 0 && dot < 1 ? <circle r={12} fill={C.haritala} cx={bezier(dot, 1590, 1590, 330, 330)} cy={bezier(dot, 610, 860, 860, 610)} /> : null}
      </svg>
      {nodes.map((n, i) => {
        const p = fade(frame, 8 + i * 10, 26 + i * 10);
        return (
          <div key={n.title} style={{ position: "absolute", left: n.x - 150, top: 420, width: 300, height: 200, opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}>
            <div
              style={{
                height: 130,
                borderRadius: "65px / 50%",
                background: C.tala,
                border: `2px solid ${C.talaEdge}`,
                display: "grid",
                placeItems: "center",
                fontFamily: VERSE,
                fontSize: 40,
                color: n.color,
              }}
            >
              {n.title}
            </div>
            <div style={{ marginTop: 18, textAlign: "center", fontFamily: UI, fontSize: 24, color: C.patraMuted }}>{n.line}</div>
          </div>
        );
      })}
      <div style={{ position: "absolute", top: 880, width: "100%", textAlign: "center", fontFamily: UI, fontSize: 28, color: C.patra, opacity: fade(frame, 90, 110) }}>
        Until every pāda fits, or the rounds run out.
      </div>
    </AbsoluteFill>
  );
}

/** A point on a cubic Bézier, one axis. */
function bezier(t: number, a: number, b: number, c: number, d: number) {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
}

// ---------- 5. Hear ----------

const HEAR = [
  { from: 0, to: 4 },
  { from: 4.5, to: 10.5, rate: 2 },
  { from: 19.5, to: 22.5 },
];

export function Hear() {
  return (
    <AbsoluteFill>
      <Background glow={0.5} glowAt="65% 50%" />
      <FeatureTitle index="01" title="Hear" line="A stylus incises the verse. Play its rhythm, then tap it back." />
      <DeviceFrame x={640} y={170} width={1180}>
        <Clip src="hear" segments={HEAR} />
      </DeviceFrame>
      <Callout x={110} y={640} delay={130} width={480}>
        Guru gets two beats, laghu one: the metre becomes something you can hear.
      </Callout>
      <Callout x={110} y={800} delay={215} width={480}>
        Tapped back and scored: 8 of 8 syllables.
      </Callout>
    </AbsoluteFill>
  );
}
export const HEAR_FRAMES = clipLength(HEAR);

// ---------- 6. Compose: a live run, then the side-by-side ----------

const LIVE = [
  { from: 6, to: 10 },
  { from: 10, to: 40, rate: 6 },
];
const DUEL = [
  { from: 6, to: 28, rate: 4 },
  { from: 44, to: 47 },
];
const LIVE_FRAMES = clipLength(LIVE);

export function Compose() {
  const frame = useCurrentFrame();
  const duel = frame >= LIVE_FRAMES;
  const local = frame - LIVE_FRAMES;
  return (
    <AbsoluteFill>
      <Background glow={0.5} glowAt="65% 50%" />
      {!duel ? (
        <>
          <FeatureTitle index="02" title="Compose" line="The LLM drafts. Piṅgala marks each misfit syllable and sends the fixes back." />
          <DeviceFrame x={640} y={170} width={1180}>
            <Clip src="compose-live" segments={LIVE} />
          </DeviceFrame>
          <Callout x={110} y={650} delay={24} width={480}>
            A live run: Gemini 3.5 Flash-Lite through Meru's proxy.
          </Callout>
          <Callout x={110} y={800} delay={150} width={480}>
            Every round is rescanned as it arrives. Fits lock.
          </Callout>
        </>
      ) : (
        <>
          <div style={{ position: "absolute", left: 110, top: 110, width: 470 }}>
            <Kinetic text="Side by side" delay={LIVE_FRAMES} size={64} />
            <div style={{ fontFamily: UI, fontSize: 24, color: C.patraMuted, marginTop: 14, opacity: fade(local, 6, 20) }}>
              A recorded real run, mandākrāntā, 17 syllables a line
            </div>
            <div style={{ marginTop: 60, fontFamily: UI, fontSize: 26, color: C.patraMuted, opacity: fade(local, 20, 34) }}>LLM alone</div>
            <div style={{ fontFamily: VERSE, fontSize: 92, color: C.patra, opacity: fade(local, 20, 34) }}>
              <CountUp to={43} start={LIVE_FRAMES + 24} dur={30} /> <span style={{ fontSize: 40, color: C.patraMuted }}>of 68</span>
            </div>
            <div style={{ marginTop: 26, fontFamily: UI, fontSize: 26, color: C.haritala, opacity: fade(local, 60, 74) }}>LLM + Piṅgala</div>
            <div style={{ fontFamily: VERSE, fontSize: 92, color: C.tala, opacity: fade(local, 60, 74) }}>
              <CountUp from={46} to={68} start={LIVE_FRAMES + 64} dur={90} /> <span style={{ fontSize: 40, color: C.patraMuted }}>of 68</span>
            </div>
            <div style={{ fontFamily: UI, fontSize: 22, color: C.patraMuted, opacity: fade(local, 150, 164) }}>syllables that fit · 4 rounds</div>
          </div>
          <DeviceFrame x={640} y={170} width={1180} from="below">
            <Sequence from={LIVE_FRAMES} layout="none">
              <Clip src="compose-duel" segments={DUEL} />
            </Sequence>
          </DeviceFrame>
          <Callout x={110} y={860} delay={LIVE_FRAMES + 170} width={480}>
            The exact feedback the model receives.
          </Callout>
        </>
      )}
    </AbsoluteFill>
  );
}
export const COMPOSE_FRAMES = LIVE_FRAMES + clipLength(DUEL);

// ---------- 7. Count ----------

const COUNT = [
  { from: 1, to: 10, rate: 2 },
  { from: 11.5, to: 17 },
];

export function Count() {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Background glow={0.5} glowAt="65% 50%" />
      <FeatureTitle index="03" title="Count" line="Piṅgala's procedures: list every pattern, find a row, find a pattern." />
      <DeviceFrame x={640} y={170} width={1180} from="left">
        <Clip src="count" segments={COUNT} />
      </DeviceFrame>
      <div style={{ position: "absolute", left: 110, top: 640, width: 500, opacity: fade(frame, 170, 186) }}>
        <div style={{ fontFamily: UI, fontSize: 26, color: C.patraMuted }}>Mandākrāntā is row</div>
        <div style={{ fontFamily: VERSE, fontSize: 104, color: C.haritala, lineHeight: 1.1 }}>
          <CountUp to={18929} start={172} dur={40} />
        </div>
        <div style={{ fontFamily: UI, fontSize: 26, color: C.patraMuted }}>of 131,072 patterns of 17 syllables</div>
      </div>
    </AbsoluteFill>
  );
}
export const COUNT_FRAMES = clipLength(COUNT);

// ---------- 8. Meru ----------

const MERU = [{ from: 0, to: 4 }];
const MERU_CLIP = clipLength(MERU);

export function Meru() {
  const frame = useCurrentFrame();
  if (frame < MERU_CLIP) {
    return (
      <AbsoluteFill>
        <Background glow={0.5} glowAt="65% 50%" />
        <FeatureTitle index="04" title="Meru" line="The triangle that counts patterns, built cell by cell." />
        <DeviceFrame x={640} y={170} width={1180}>
          <Clip src="meru" segments={MERU} />
        </DeviceFrame>
      </AbsoluteFill>
    );
  }
  const local = frame - MERU_CLIP;
  return (
    <AbsoluteFill style={{ opacity: fade(local, 0, 8) }}>
      <Sequence from={MERU_CLIP}>
        <MountainShot />
      </Sequence>
      <div style={{ position: "absolute", left: 120, top: 110 }}>
        <Kinetic text="Each number is the sum of the two above it." delay={MERU_CLIP + 6} size={52} style={{ width: 760 }} />
      </div>
    </AbsoluteFill>
  );
}

function MountainShot() {
  return <Mountain3D />;
}

// ---------- 9. Evidence ----------

const EVIDENCE = [{ from: 1, to: 11, rate: 2 }];

export function Evidence() {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Background glow={0.5} glowAt="65% 50%" />
      <FeatureTitle index="05" title="Evidence" line="Every historical claim, sourced and labelled." />
      <DeviceFrame x={640} y={170} width={1180} from="below">
        <Clip src="evidence" segments={EVIDENCE} />
      </DeviceFrame>
      <div style={{ position: "absolute", left: 110, top: 660, display: "grid", gap: 18, justifyItems: "start" }}>
        {(
          [
            ["Documented", "outline"],
            ["Commentator's reading", "lac"],
            ["Modern equivalence", "raised"],
          ] as const
        ).map(([label, tone], i) => (
          <div key={label} style={{ opacity: fade(frame, 40 + i * 10, 54 + i * 10) }}>
            <Chip tone={tone}>{label}</Chip>
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
}
export const EVIDENCE_FRAMES = clipLength(EVIDENCE);

// ---------- 10. Research ----------

const CONDITION_LABEL: Record<string, string> = {
  B0: "One draft",
  B1: "Best of 5 drafts",
  F1: "Pass / fail feedback",
  F2: "Pattern feedback",
  F3: "Syllable-level fixes",
};

export function Research() {
  const frame = useCurrentFrame();
  const max = Math.max(...pilot.conditions.map((c) => c.fullFit), 0.01);
  return (
    <AbsoluteFill>
      <Background glow={0.4} glowAt="70% 55%" />
      <div style={{ position: "absolute", left: 120, top: 150, width: 640 }}>
        <Kinetic text="Built for research." size={80} />
        <div style={{ height: 30 }} />
        {[
          "A harness runs the same loop in Node",
          "5 models · 3 providers · 6 metres",
          "Feedback ablation against resampling",
          "Resumable, append-only results",
        ].map((line, i) => (
          <div key={line} style={{ fontFamily: UI, fontSize: 30, color: C.patra, marginTop: 22, opacity: fade(frame, 20 + i * 12, 34 + i * 12), display: "flex", gap: 16, alignItems: "center" }}>
            <span style={{ width: 12, height: 12, borderRadius: 6, background: C.haritala }} />
            {line}
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 960, top: 190, width: 840 }}>
        <div style={{ fontFamily: UI, fontWeight: 600, fontSize: 28, color: C.patra, opacity: fade(frame, 40, 56) }}>
          Verses that fully fit, within 5 calls
        </div>
        <div style={{ fontFamily: UI, fontSize: 22, color: C.patraMuted, marginTop: 6, opacity: fade(frame, 40, 56) }}>
          Pilot · {pilot.runs} runs · 4 models · anuṣṭubh and mandākrāntā
        </div>
        {pilot.conditions.map((c, i) => {
          const p = interpolate(frame, [60 + i * 10, 110 + i * 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: ease });
          return (
            <div key={c.id} style={{ display: "grid", gridTemplateColumns: "280px 1fr 80px", alignItems: "center", gap: 18, marginTop: 30, opacity: Math.min(1, p * 3) }}>
              <span style={{ fontFamily: UI, fontSize: 24, color: C.patraMuted }}>{CONDITION_LABEL[c.id]}</span>
              <div style={{ height: 28, borderRadius: 6, background: C.nilaRaised }}>
                <div style={{ height: "100%", width: `${(c.fullFit / max) * 100 * p}%`, borderRadius: 6, background: c.id.startsWith("F") ? C.tala : C.patraMuted }} />
              </div>
              <span style={{ fontFamily: VERSE, fontSize: 34, color: C.patra, textAlign: "right" }}>{Math.round(c.fullFit * 100 * p)}%</span>
            </div>
          );
        })}
        <div style={{ marginTop: 36, fontFamily: UI, fontSize: 22, color: C.patraMuted, opacity: fade(frame, 170, 190), lineHeight: 1.5 }}>
          Early numbers, not yet a result: the full grid of 1,500 runs comes next.
        </div>
      </div>
    </AbsoluteFill>
  );
}

// ---------- 11. Montage: quick cuts on the half bar ----------

const MONTAGE = [
  { src: "hear", at: 1.4, word: "Hear" },
  { src: "compose-duel", at: 14, word: "Compose" },
  { src: "compose-live", at: 43, word: "Revise" },
  { src: "count", at: 13.5, word: "Count" },
  { src: "meru", at: 1, word: "Meru" },
  { src: "hear", at: 20.2, word: "Learn" },
];

export function Montage() {
  const frame = useCurrentFrame();
  const cut = 37.5;
  const i = Math.min(MONTAGE.length - 1, Math.floor(frame / cut));
  const local = frame - i * cut;
  const m = MONTAGE[i];
  return (
    <AbsoluteFill style={{ background: C.nila }}>
      {MONTAGE.map((shot, k) => (
        <Sequence key={k} from={Math.round(k * cut)} durationInFrames={Math.round((k + 1) * cut) - Math.round(k * cut)}>
          <AbsoluteFill style={{ transform: `scale(${1.04 + 0.05 * (local / cut)})` }}>
            <Clip src={shot.src} segments={[{ from: shot.at, to: shot.at + 1.3 }]} />
          </AbsoluteFill>
        </Sequence>
      ))}
      <AbsoluteFill style={{ background: "linear-gradient(0deg, rgba(30,36,69,.9) 0%, rgba(30,36,69,0) 45%)" }} />
      <div style={{ position: "absolute", left: 120, bottom: 110, fontFamily: VERSE, fontSize: 120, color: C.patra, opacity: fade(local, 0, 6) }}>
        {m.word}
        <span style={{ color: C.haritala }}>.</span>
      </div>
    </AbsoluteFill>
  );
}

// ---------- 12. End card ----------

export function EndCard() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame, fps, config: { damping: 18 } });
  return (
    <AbsoluteFill>
      <Background glow={1} />
      <div style={{ position: "absolute", top: 250, width: "100%", display: "grid", justifyItems: "center" }}>
        <div
          style={{
            width: 900 * p,
            height: 210,
            borderRadius: "105px / 50%",
            background: C.tala,
            border: `2px solid ${C.talaEdge}`,
            boxShadow: "0 1px 0 rgba(255,255,255,.25) inset, 0 30px 60px rgba(0,0,0,.4)",
            display: "grid",
            placeItems: "center",
            overflow: "hidden",
          }}
        >
          <span style={{ fontFamily: VERSE, fontSize: 150, color: C.kajal, textShadow: "0 1px 0 rgba(255,255,255,.35)", opacity: fade(frame, 10, 24) }}>Meru</span>
        </div>
        <div style={{ marginTop: 50, textAlign: "center" }}>
          <Kinetic text="Piṅgala's rules, checked syllable by syllable." delay={20} size={46} />
        </div>
        <div style={{ marginTop: 40, fontFamily: UI, fontSize: 26, color: C.patraMuted, opacity: fade(frame, 40, 56) }}>
          HS271TA · Indian Knowledge Systems · RV College of Engineering
        </div>
        <div style={{ marginTop: 16, fontFamily: UI, fontSize: 22, color: C.patraMuted, opacity: fade(frame, 50, 66) }}>
          Meru checks metre only. Grammar and meaning are not verified.
        </div>
      </div>
    </AbsoluteFill>
  );
}
