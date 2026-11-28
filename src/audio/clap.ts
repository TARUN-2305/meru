// Microphone clap capture for the class demo. Starts only on a user click; stop() releases the microphone.
import { OnsetGate, rmsOf } from "./onset";

export class ClapDetector {
  private stream: MediaStream | null = null;
  private context: AudioContext | null = null;
  private frame = 0;

  static get supported(): boolean {
    return (
      typeof navigator !== "undefined" &&
      typeof navigator.mediaDevices?.getUserMedia === "function" &&
      typeof window !== "undefined" &&
      "AudioContext" in window
    );
  }

  /** Asks for the microphone, then calls onClap with a performance.now() time for each clap. */
  async start(onClap: (timeMs: number) => void): Promise<void> {
    this.stop();
    // Echo cancellation and noise suppression both eat claps, so turn them off.
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    this.context = new AudioContext();
    const analyser = this.context.createAnalyser();
    analyser.fftSize = 1024;
    this.context.createMediaStreamSource(this.stream).connect(analyser);

    const gate = new OnsetGate();
    const buffer = new Float32Array(analyser.fftSize);
    const listen = () => {
      analyser.getFloatTimeDomainData(buffer);
      const now = performance.now();
      if (gate.feed(rmsOf(buffer), now)) onClap(now);
      this.frame = requestAnimationFrame(listen);
    };
    this.frame = requestAnimationFrame(listen);
  }

  stop(): void {
    cancelAnimationFrame(this.frame);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    void this.context?.close();
    this.context = null;
  }
}
