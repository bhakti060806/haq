import { afterEach, describe, expect, it, vi } from "vitest";
import { SILENCE_TIMEOUT_MS, SPEECH_END_QUIET_MS, TTS_RATE, TTS_WATCHDOG_MIN_MS } from "../../src/config";
import { isEchoTranscript } from "../../src/speech/bargeIn";
import { MockStt, MockTts } from "../../src/speech/mockAdapters";
import { WebSpeechStt } from "../../src/speech/webSpeechStt";
import { splitPreservingSentences, WebSpeechTts } from "../../src/speech/webSpeechTts";

describe("speech adapters & barge-in", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("MockStt listens with stt.listen(lang) and redacts 12 digits", async () => {
    const stt = new MockStt();
    const p = stt.listen("hi-IN");
    stt.injectSpeech("मेरा आधार 1234 5678 9012 है", 0.85);
    const out = await p;
    expect(out.kind).toBe("result");
    if (out.kind === "result") {
      expect(out.result.transcript).toBe("मेरा आधार [REDACTED-12-DIGITS] है");
      expect(out.result.confidence).toBe(0.85);
    }
  });

  it("MockTts records spoken messages and supports tts.speak(text, lang)", async () => {
    const tts = new MockTts();
    await tts.speak("Namaste", "en-IN");
    expect(tts.spokenLog).toEqual([{ text: "Namaste", lang: "en-IN" }]);
  });

  it("WebSpeechStt triggers 6s silence timer and 2s quiet finalisation", async () => {
    vi.useFakeTimers();

    class FakeRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((ev: unknown) => void) | null = null;
      onerror: ((ev: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      static lastInstance: FakeRecognition | null = null;
      constructor() {
        FakeRecognition.lastInstance = this;
      }
      start() {}
      stop() {}
      abort() {}
    }

    vi.stubGlobal("SpeechRecognition", FakeRecognition);

    const stt = new WebSpeechStt();
    expect(stt.isSupported()).toBe(true);

    // Silence after 6 seconds
    const silencePromise = stt.listen("hi-IN");
    vi.advanceTimersByTime(SILENCE_TIMEOUT_MS);
    await expect(silencePromise).resolves.toEqual({ kind: "silence" });

    // Interim speech then 2 seconds of quiet -> finalises & redacts
    const interims: string[] = [];
    const speechPromise = stt.listen("en-IN", { onInterim: (t) => interims.push(t) });
    FakeRecognition.lastInstance?.onresult?.({
      resultIndex: 0,
      results: {
        length: 1,
        0: {
          isFinal: false,
          length: 1,
          0: { transcript: "widow pension 123456789012", confidence: 0.8 }
        }
      }
    });
    expect(interims).toEqual(["widow pension [REDACTED-12-DIGITS]"]);
    vi.advanceTimersByTime(SPEECH_END_QUIET_MS);
    const outcome = await speechPromise;
    expect(outcome).toEqual({
      kind: "result",
      result: {
        transcript: "widow pension [REDACTED-12-DIGITS]",
        confidence: 0.8,
        isFinal: true
      }
    });
  });

  it("WebSpeechStt maps network and not-allowed errors", async () => {
    class ErrorRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((ev: unknown) => void) | null = null;
      onerror: ((ev: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      static mode: "network" | "not-allowed" = "network";
      start() {
        this.onerror?.({ error: ErrorRecognition.mode });
      }
      stop() {}
      abort() {}
    }

    vi.stubGlobal("SpeechRecognition", ErrorRecognition);
    const stt = new WebSpeechStt();

    ErrorRecognition.mode = "network";
    await expect(stt.listen("en-IN")).resolves.toEqual({ kind: "network" });

    ErrorRecognition.mode = "not-allowed";
    await expect(stt.listen("en-IN")).resolves.toEqual({ kind: "denied" });
  });

  it("WebSpeechTts falls back mr-IN -> hi-IN, uses rate 0.85, and resolves via watchdog", async () => {
    vi.useFakeTimers();

    const spokenUtterances: Array<{ text: string; lang: string; rate: number }> = [];
    class FakeUtterance {
      text: string;
      lang = "";
      rate = 1;
      voice: SpeechSynthesisVoice | null = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) {
        this.text = text;
      }
    }

    vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [{ name: "Google हिन्दी", lang: "hi-IN" }] as SpeechSynthesisVoice[],
      addEventListener: () => {},
      speak: (u: FakeUtterance) => {
        spokenUtterances.push({ text: u.text, lang: u.lang, rate: u.rate });
        // Deliberately omit u.onend() to verify watchdog resolves the promise
      },
      cancel: () => {}
    });

    const tts = new WebSpeechTts();
    const info = tts.getVoiceInfo("mr-IN");
    expect(info.fallbackNote).toBe("mr-to-hi");
    expect(info.voiceLang).toBe("hi-IN");

    expect(splitPreservingSentences("Hello. How are you?")).toEqual(["Hello.", "How are you?"]);

    const speakPromise = tts.speak("नमस्ते। कैसे हैं?", "mr-IN");
    await vi.advanceTimersByTimeAsync(TTS_WATCHDOG_MIN_MS * 2 + 500);
    await speakPromise;

    expect(spokenUtterances).toHaveLength(2);
    expect(spokenUtterances[0]?.rate).toBe(TTS_RATE);
    expect(spokenUtterances[0]?.lang).toBe("hi-IN");
  });

  it("discards transcripts echoing Haq's spoken line without discarding real user answers", () => {
    const haqLine = "Which pension? Old-age, widow, or disability?";
    expect(isEchoTranscript("Which pension old-age widow or disability", haqLine)).toBe(true);
    expect(isEchoTranscript("widow pension", haqLine)).toBe(false);
    expect(isEchoTranscript("Maharashtra", haqLine)).toBe(false);
  });
});
