import type { Lang } from "../engine/types";

export interface SttResult {
  transcript: string;
  confidence: number | null;
  isFinal: boolean;
}

export type SttOutcome =
  | { kind: "result"; result: SttResult }
  | { kind: "silence" }
  | { kind: "noise" }
  | { kind: "denied" }
  | { kind: "unsupported" }
  | { kind: "network" }
  | { kind: "aborted" };

export interface SttListenOptions {
  onInterim?: (text: string) => void;
  maxMs?: number;
  silenceMs?: number;
}

export interface Stt {
  isSupported(): boolean;
  listen(lang: Lang, opts?: SttListenOptions): Promise<SttOutcome>;
  abort(): void;
  finishNow?: () => void;
}

export interface VoiceInfo {
  requestedLang: Lang;
  voiceName: string | null;
  voiceLang: string | null;
  fallbackNote: "none" | "mr-to-hi" | "captions-only";
}

export interface Tts {
  speak(text: string, lang: Lang): Promise<void>;
  cancel(): void;
  setMuted?: (muted: boolean) => void;
  getVoiceInfo?: (lang: Lang) => VoiceInfo;
}
