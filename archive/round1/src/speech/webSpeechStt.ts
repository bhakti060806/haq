import { SILENCE_TIMEOUT_MS, SPEECH_END_QUIET_MS } from "../config";
import type { Lang } from "../engine/types";
import { redactTwelveDigits } from "../nlu/redact";
import type { Stt, SttListenOptions, SttOutcome } from "./types";

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: BrowserSpeechRecognitionResult;
  };
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export class WebSpeechStt implements Stt {
  private activeRecognition: BrowserSpeechRecognition | null = null;
  private activeFinish: (() => void) | null = null;
  private activeAbort: (() => void) | null = null;

  isSupported(): boolean {
    return getRecognitionCtor() !== null;
  }

  listen(lang: Lang, opts?: SttListenOptions): Promise<SttOutcome> {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      return Promise.resolve({ kind: "unsupported" });
    }

    this.abort();

    return new Promise((resolve) => {
      const recognition = new Ctor();
      const isContinuous = typeof opts?.maxMs === "number";
      const silenceMs = opts?.silenceMs ?? SILENCE_TIMEOUT_MS;

      recognition.lang = lang;
      recognition.continuous = isContinuous;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      this.activeRecognition = recognition;

      let settled = false;
      let hasSpoken = false;
      let finalTranscript = "";
      let latestInterim = "";
      let latestConfidence: number | null = null;
      let finishing = false;

      let silenceTimer: ReturnType<typeof setTimeout> | null = null;
      let quietTimer: ReturnType<typeof setTimeout> | null = null;
      let maxTimer: ReturnType<typeof setTimeout> | null = null;

      const clearAllTimers = () => {
        if (silenceTimer !== null) {
          clearTimeout(silenceTimer);
          silenceTimer = null;
        }
        if (quietTimer !== null) {
          clearTimeout(quietTimer);
          quietTimer = null;
        }
        if (maxTimer !== null) {
          clearTimeout(maxTimer);
          maxTimer = null;
        }
      };

      const settle = (outcome: SttOutcome) => {
        if (settled) return;
        settled = true;
        clearAllTimers();
        if (this.activeRecognition === recognition) {
          this.activeRecognition = null;
          this.activeFinish = null;
          this.activeAbort = null;
        }
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        resolve(outcome);
      };

      const commitTranscript = () => {
        finishing = true;
        const combined = redactTwelveDigits(
          `${finalTranscript} ${latestInterim}`.replace(/\s+/g, " ").trim()
        );
        try {
          recognition.stop();
        } catch {
          // ignore if already stopped
        }
        if (!combined) {
          settle({ kind: "silence" });
        } else {
          settle({
            kind: "result",
            result: {
              transcript: combined,
              confidence: latestConfidence,
              isFinal: true
            }
          });
        }
      };

      this.activeFinish = () => {
        if (!settled) {
          commitTranscript();
        }
      };

      this.activeAbort = () => {
        if (!settled) {
          try {
            recognition.abort();
          } catch {
            // ignore
          }
          settle({ kind: "aborted" });
        }
      };

      // Own 6-second silence timer (do not rely on browser no-speech alone)
      silenceTimer = setTimeout(() => {
        if (!hasSpoken && !settled) {
          try {
            recognition.abort();
          } catch {
            // ignore
          }
          settle({ kind: "silence" });
        }
      }, silenceMs);

      if (typeof opts?.maxMs === "number") {
        maxTimer = setTimeout(() => {
          if (!settled) {
            commitTranscript();
          }
        }, opts.maxMs);
      }

      recognition.onresult = (event) => {
        let finals = "";
        let interim = "";
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const alt = res?.[0];
          if (!res || !alt) continue;
          if (res.isFinal) {
            finals += ` ${alt.transcript}`;
            if (typeof alt.confidence === "number") {
              latestConfidence = alt.confidence;
            }
          } else {
            interim += ` ${alt.transcript}`;
            if (latestConfidence === null && typeof alt.confidence === "number") {
              latestConfidence = alt.confidence;
            }
          }
        }
        finalTranscript = finals.trim();
        latestInterim = interim.trim();
        const combined = redactTwelveDigits(
          `${finalTranscript} ${latestInterim}`.replace(/\s+/g, " ").trim()
        );

        if (combined.length > 0) {
          hasSpoken = true;
          if (silenceTimer !== null) {
            clearTimeout(silenceTimer);
            silenceTimer = null;
          }
          opts?.onInterim?.(combined);

          if (!isContinuous) {
            if (quietTimer !== null) {
              clearTimeout(quietTimer);
            }
            quietTimer = setTimeout(() => {
              commitTranscript();
            }, SPEECH_END_QUIET_MS);
          }
        }
      };

      recognition.onerror = (event) => {
        if (finishing) return;
        switch (event.error) {
          case "no-speech":
            settle({ kind: "silence" });
            break;
          case "audio-capture":
          case "not-allowed":
          case "service-not-allowed":
            settle({ kind: "denied" });
            break;
          case "network":
            settle({ kind: "network" });
            break;
          case "aborted":
            settle({ kind: "aborted" });
            break;
          default:
            settle({ kind: "noise" });
            break;
        }
      };

      recognition.onend = () => {
        if (settled) return;
        if (finishing || hasSpoken) {
          commitTranscript();
        } else {
          settle({ kind: "silence" });
        }
      };

      try {
        recognition.start();
      } catch {
        settle({ kind: "unsupported" });
      }
    });
  }

  finishNow(): void {
    this.activeFinish?.();
  }

  abort(): void {
    this.activeAbort?.();
  }
}
