import type { Lang } from "../engine/types";
import { redactTwelveDigits } from "../nlu/redact";
import type { Stt, SttListenOptions, SttOutcome, Tts, VoiceInfo } from "./types";

export class MockStt implements Stt {
  private supported: boolean;
  private queue: SttOutcome[] = [];
  private pendingResolve: ((outcome: SttOutcome) => void) | null = null;
  private currentInterim = "";
  private activeOpts: SttListenOptions | undefined;

  constructor(supported = true) {
    this.supported = supported;
  }

  setSupported(supported: boolean): void {
    this.supported = supported;
  }

  isSupported(): boolean {
    return this.supported;
  }

  enqueue(outcome: SttOutcome): void {
    const safeOutcome = this.redactOutcome(outcome);
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      this.activeOpts = undefined;
      resolve(safeOutcome);
      return;
    }
    this.queue.push(safeOutcome);
  }

  injectSpeech(transcript: string, confidence: number | null = 0.9): void {
    const safeText = redactTwelveDigits(transcript);
    this.currentInterim = safeText;
    this.activeOpts?.onInterim?.(safeText);
    this.enqueue({
      kind: "result",
      result: { transcript: safeText, confidence, isFinal: true }
    });
  }

  listen(_lang: Lang, opts?: SttListenOptions): Promise<SttOutcome> {
    if (!this.supported) {
      return Promise.resolve({ kind: "unsupported" });
    }
    if (this.queue.length > 0) {
      const next = this.queue.shift()!;
      if (next.kind === "result") {
        opts?.onInterim?.(next.result.transcript);
      }
      return Promise.resolve(next);
    }
    this.activeOpts = opts;
    this.currentInterim = "";
    return new Promise((resolve) => {
      this.pendingResolve = resolve;
    });
  }

  finishNow(): void {
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      this.activeOpts = undefined;
      resolve({
        kind: "result",
        result: { transcript: this.currentInterim, confidence: 0.9, isFinal: true }
      });
    }
  }

  abort(): void {
    if (this.pendingResolve) {
      const resolve = this.pendingResolve;
      this.pendingResolve = null;
      this.activeOpts = undefined;
      resolve({ kind: "aborted" });
    }
  }

  private redactOutcome(outcome: SttOutcome): SttOutcome {
    if (outcome.kind !== "result") {
      return outcome;
    }
    return {
      kind: "result",
      result: {
        ...outcome.result,
        transcript: redactTwelveDigits(outcome.result.transcript)
      }
    };
  }
}

export class MockTts implements Tts {
  public readonly spokenLog: Array<{ text: string; lang: Lang }> = [];
  private muted = false;
  private delayMs: number;
  private activeTimer: ReturnType<typeof setTimeout> | null = null;
  private activeResolve: (() => void) | null = null;

  constructor(delayMs = 0) {
    this.delayMs = delayMs;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  getVoiceInfo(lang: Lang): VoiceInfo {
    return {
      requestedLang: lang,
      voiceName: this.muted ? "Muted (Mock)" : `Mock Voice (${lang})`,
      voiceLang: lang,
      fallbackNote: "none"
    };
  }

  speak(text: string, lang: Lang): Promise<void> {
    this.cancel();
    this.spokenLog.push({ text, lang });
    if (this.delayMs <= 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.activeResolve = resolve;
      this.activeTimer = setTimeout(() => {
        this.activeTimer = null;
        this.activeResolve = null;
        resolve();
      }, this.delayMs);
    });
  }

  cancel(): void {
    if (this.activeTimer !== null) {
      clearTimeout(this.activeTimer);
      this.activeTimer = null;
    }
    if (this.activeResolve) {
      const r = this.activeResolve;
      this.activeResolve = null;
      r();
    }
  }
}
