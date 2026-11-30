import { TTS_RATE, TTS_WATCHDOG_MIN_MS, TTS_WATCHDOG_MS_PER_WORD } from "../config";
import type { Lang } from "../engine/types";
import { countWords } from "../strings/format";
import type { Tts, VoiceInfo } from "./types";

export function splitPreservingSentences(text: string): string[] {
  const matches = text.match(/[^.।?!]+[.।?!]*/gu);
  if (!matches) {
    const trimmed = text.trim();
    return trimmed ? [trimmed] : [];
  }
  return matches.map((s) => s.trim()).filter((s) => s.length > 0);
}

export class WebSpeechTts implements Tts {
  private voices: SpeechSynthesisVoice[] = [];
  private muted = false;
  private cancelled = false;
  private currentFinish: (() => void) | null = null;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private voicesListenerAttached = false;

  constructor() {
    this.refreshVoices();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.cancel();
    }
  }

  refreshVoices(): void {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    const synth = window.speechSynthesis;
    this.voices = synth.getVoices();
    if (!this.voicesListenerAttached && typeof synth.addEventListener === "function") {
      synth.addEventListener("voiceschanged", () => {
        this.voices = synth.getVoices();
      });
      this.voicesListenerAttached = true;
    }
  }

  private findVoice(lang: Lang): { voice: SpeechSynthesisVoice | null; info: VoiceInfo } {
    this.refreshVoices();
    const prefix = lang.slice(0, 2).toLowerCase();
    const exact = this.voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase());
    if (exact) {
      return {
        voice: exact,
        info: {
          requestedLang: lang,
          voiceName: exact.name,
          voiceLang: exact.lang,
          fallbackNote: "none"
        }
      };
    }

    const prefixMatch = this.voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (prefixMatch) {
      return {
        voice: prefixMatch,
        info: {
          requestedLang: lang,
          voiceName: prefixMatch.name,
          voiceLang: prefixMatch.lang,
          fallbackNote: "none"
        }
      };
    }

    // Marathi fallback to Hindi if no mr-IN voice exists
    if (lang === "mr-IN") {
      const hiVoice =
        this.voices.find((v) => v.lang.toLowerCase() === "hi-in") ??
        this.voices.find((v) => v.lang.toLowerCase().startsWith("hi"));
      if (hiVoice) {
        return {
          voice: hiVoice,
          info: {
            requestedLang: lang,
            voiceName: hiVoice.name,
            voiceLang: hiVoice.lang,
            fallbackNote: "mr-to-hi"
          }
        };
      }
    }

    return {
      voice: null,
      info: {
        requestedLang: lang,
        voiceName: null,
        voiceLang: null,
        fallbackNote: "captions-only"
      }
    };
  }

  getVoiceInfo(lang: Lang): VoiceInfo {
    return this.findVoice(lang).info;
  }

  async speak(text: string, lang: Lang): Promise<void> {
    this.cancel();
    this.cancelled = false;

    if (
      this.muted ||
      typeof window === "undefined" ||
      !("speechSynthesis" in window) ||
      typeof SpeechSynthesisUtterance === "undefined"
    ) {
      return;
    }

    const { voice, info } = this.findVoice(lang);
    if (info.fallbackNote === "captions-only" && this.voices.length > 0) {
      // No usable voice for this language; captions remain visible
      return;
    }

    const sentences = splitPreservingSentences(text);
    for (const sentence of sentences) {
      if (this.cancelled) {
        break;
      }
      await this.speakSingleSentence(sentence, voice ? (voice.lang as Lang) : lang, voice);
    }
  }

  private speakSingleSentence(
    sentence: string,
    lang: string,
    voice: SpeechSynthesisVoice | null
  ): Promise<void> {
    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(sentence);
      utterance.lang = lang;
      utterance.rate = TTS_RATE;
      if (voice) {
        utterance.voice = voice;
      }

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (this.watchdogTimer !== null) {
          clearTimeout(this.watchdogTimer);
          this.watchdogTimer = null;
        }
        if (this.currentFinish === finish) {
          this.currentFinish = null;
        }
        utterance.onend = null;
        utterance.onerror = null;
        resolve();
      };

      this.currentFinish = finish;
      const watchdogMs = Math.max(
        TTS_WATCHDOG_MIN_MS,
        countWords(sentence) * TTS_WATCHDOG_MS_PER_WORD
      );
      this.watchdogTimer = setTimeout(finish, watchdogMs);

      utterance.onend = finish;
      utterance.onerror = finish;

      try {
        synth.speak(utterance);
      } catch {
        finish();
      }
    });
  }

  cancel(): void {
    this.cancelled = true;
    if (this.watchdogTimer !== null) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (this.currentFinish) {
      const f = this.currentFinish;
      this.currentFinish = null;
      f();
    }
  }
}
