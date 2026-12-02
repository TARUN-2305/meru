// Original score for the product video, synthesised in code (no samples, no licences): a tanpura-like drone on D,
// a soft pulse at 96 BPM, chimes on section cuts, and Meru's own rhythm tones (laghu 660 Hz short, guru 440 Hz long,
// as in src/audio/rhythm.ts) for Gītā 1.1's first pāda in the cold open. Writes public/score.wav (100 s, 48 kHz).
import { writeFile } from "node:fs/promises";

const RATE = 48_000;
const SECONDS = 100;
const BPM = 96;
const BEAT = 60 / BPM; // 0.625 s; a 4/4 bar is 2.5 s
const N = RATE * SECONDS;
const L = new Float32Array(N);
const R = new Float32Array(N);

/** Section cuts in seconds, shared with src/timing.ts. */
export const CUTS = [0, 7.5, 15, 22.5, 27.5, 37.5, 55, 65, 72.5, 77.5, 87.5, 95];

function add(start, dur, fn, pan = 0) {
  const s0 = Math.floor(start * RATE);
  const n = Math.floor(dur * RATE);
  const gl = Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = Math.sin(((pan + 1) * Math.PI) / 4);
  for (let i = 0; i < n && s0 + i < N; i++) {
    const v = fn(i / RATE);
    L[s0 + i] += v * gl;
    R[s0 + i] += v * gr;
  }
}

// --- Tanpura: a plucked string with a buzzing bridge, cycling Pa Sa Sa Sa (low), one pluck every 1.25 s.
const D2 = 73.42;
const notes = [D2 * 1.5, D2 * 2, D2 * 2, D2];
function pluck(f) {
  return (t) => {
    let v = 0;
    for (let h = 1; h <= 12; h++) {
      const decay = Math.exp(-t * (0.6 + h * 0.18));
      const buzz = 1 + 0.35 * Math.sin(2 * Math.PI * 3.1 * t + h); // jawari shimmer
      v += (Math.sin(2 * Math.PI * f * h * t + h * 0.7) / h ** 0.9) * decay * buzz;
    }
    return 0.05 * v * Math.min(1, t * 60);
  };
}
for (let t = 0, k = 0; t < 96; t += 1.25, k++) {
  const fadeIn = Math.min(1, t / 4);
  const p = pluck(notes[k % 4]);
  add(t, 5, (x) => p(x) * fadeIn, k % 2 ? 0.35 : -0.35);
}

// --- Low pad that swells into each section.
add(0, SECONDS, (t) => {
  const env = Math.min(1, t / 6) * Math.min(1, (SECONDS - t) / 4);
  const lfo = 0.6 + 0.4 * Math.sin((2 * Math.PI * t) / 10);
  return 0.035 * env * lfo * (Math.sin(2 * Math.PI * D2 * t) + 0.5 * Math.sin(2 * Math.PI * D2 * 1.5 * t + 1));
});

// --- Pulse: from the problem section to the end card, a soft thump on each beat and a tick on the off-beat.
for (let t = 15; t < 95 - 1e-6; t += BEAT) {
  const strong = Math.round((t - 15) / BEAT) % 4 === 0;
  add(t, 0.35, (x) => (strong ? 0.22 : 0.15) * Math.sin(2 * Math.PI * (48 + 70 * Math.exp(-x * 30)) * x) * Math.exp(-x * 9));
  add(t + BEAT / 2, 0.06, (x) => 0.025 * (Math.random() * 2 - 1) * Math.exp(-x * 80), 0.5);
}

// --- Meru's rhythm tones in the cold open: dhar ma kṣe tre ku ruk ṣe tre (G G G G L G G G).
let at = 1.25;
for (const w of "GGGGLGGG") {
  const f = w === "G" ? 440 : 660;
  const d = w === "G" ? BEAT : BEAT / 2;
  add(at, d, (x) => 0.12 * Math.sin(2 * Math.PI * f * x) * Math.exp(-x * (w === "G" ? 5 : 10)) * Math.min(1, x * 400));
  at += d;
}

// --- Chimes on section cuts (a bell partial stack), skipping the very start.
for (const c of CUTS.slice(1)) {
  const f = c === 95 ? 587.33 : 880;
  add(c, 3, (x) => {
    const e = Math.exp(-x * 2.2) * Math.min(1, x * 300);
    return 0.05 * e * (Math.sin(2 * Math.PI * f * x) + 0.5 * Math.sin(2 * Math.PI * f * 2.76 * x) + 0.25 * Math.sin(2 * Math.PI * f * 5.4 * x));
  }, c % 5 === 0 ? 0.3 : -0.3);
}

// --- Final chord: D, A, D, F♯ swelling and fading.
add(95, 5, (x) => {
  const e = Math.min(1, x * 3) * Math.exp(-x * 0.7);
  return 0.05 * e * [146.83, 220, 293.66, 369.99].reduce((s, f) => s + Math.sin(2 * Math.PI * f * x), 0);
});

// --- Room: a few feedback delays for space.
for (const [ms, g] of [[89, 0.28], [131, 0.22], [197, 0.17]]) {
  const d = Math.floor((ms / 1000) * RATE);
  for (let i = d; i < N; i++) {
    L[i] += R[i - d] * g;
    R[i] += L[i - d] * g;
  }
}

// --- Normalise and write a 16-bit stereo WAV.
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const gain = 0.85 / peak;
const data = Buffer.alloc(44 + N * 4);
data.write("RIFF", 0);
data.writeUInt32LE(36 + N * 4, 4);
data.write("WAVEfmt ", 8);
data.writeUInt32LE(16, 16);
data.writeUInt16LE(1, 20);
data.writeUInt16LE(2, 22);
data.writeUInt32LE(RATE, 24);
data.writeUInt32LE(RATE * 4, 28);
data.writeUInt16LE(4, 32);
data.writeUInt16LE(16, 34);
data.write("data", 36);
data.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * gain)) * 32767), 44 + i * 4);
  data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * gain)) * 32767), 46 + i * 4);
}
await writeFile(new URL("../public/score.wav", import.meta.url), data);
console.log(`public/score.wav: ${SECONDS} s, peak gain ${gain.toFixed(2)}`);
