// Web Audio rhythm player (HANDOFF §5.5). Audio never autoplays: the AudioContext is created on the first play() or
// tick(), which must come from a user gesture. Without Web Audio (tests, old browsers) it keeps time silently.
import type { Weight } from "../prosody";
import { TONES, type RhythmEvent } from "./rhythm";

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextCtor })
      .webkitAudioContext
  );
}

export class RhythmPlayer {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices = new Set<OscillatorNode>();
  private startedAt = 0; // AudioContext seconds
  private fallbackStart = 0; // performance.now() ms, when there is no audio

  /** Creates or resumes the AudioContext. Call only from a user gesture. */
  unlock(): AudioContext | null {
    const Ctor = audioContextCtor();
    if (!Ctor) return null;
    if (!this.context) {
      this.context = new Ctor();
      this.master = this.context.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.context.destination);
    }
    if (this.context.state === "suspended") void this.context.resume();
    return this.context;
  }

  /** Schedules every syllable's tone on the audio clock. */
  play(events: readonly RhythmEvent[]): void {
    this.stop();
    this.fallbackStart = performance.now();
    const context = this.unlock();
    if (!context) return;
    this.startedAt = context.currentTime + 0.06;
    for (const event of events) {
      this.voice(
        event.frequency,
        this.startedAt + event.startMs / 1000,
        event.toneMs / 1000,
        event.weight,
      );
    }
  }

  /** One syllable's tone, now (the corrector's scan tick, HANDOFF §5.5). */
  note(weight: Weight): void {
    const context = this.unlock();
    if (!context) return;
    const tone = TONES[weight];
    this.voice(tone.frequency, context.currentTime, tone.toneMs / 1000, weight);
  }

  /** A short click for tap feedback. */
  tick(weight: Weight = "L"): void {
    const context = this.unlock();
    if (!context) return;
    this.voice(weight === "G" ? 440 : 880, context.currentTime, 0.05, "L");
  }

  /** Milliseconds since play(), on the audio clock when there is one, so visuals stay in step with sound. */
  elapsedMs(): number {
    if (this.context) return (this.context.currentTime - this.startedAt) * 1000;
    return performance.now() - this.fallbackStart;
  }

  stop(): void {
    for (const voice of this.voices) {
      try {
        voice.stop();
      } catch {
        // already stopped
      }
      voice.disconnect();
    }
    this.voices.clear();
  }

  private voice(
    frequency: number,
    at: number,
    seconds: number,
    weight: Weight,
  ): void {
    if (!this.context || !this.master) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = weight === "G" ? "triangle" : "sine";
    oscillator.frequency.value = frequency;
    const peak = weight === "G" ? 0.3 : 0.22;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(at);
    oscillator.stop(at + seconds + 0.03);
    oscillator.onended = () => {
      this.voices.delete(oscillator);
      gain.disconnect();
    };
    this.voices.add(oscillator);
  }
}
