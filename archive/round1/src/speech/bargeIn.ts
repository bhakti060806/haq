import { BARGE_IN_HOLD_MS, BARGE_IN_VOLUME_THRESHOLD } from "../config";
import { normaliseText, tokenizeNormalised } from "../nlu/normalise";

/**
 * Checks if a recognised transcript closely matches what Haq is currently speaking
 * so loudspeaker feedback is discarded instead of acted on.
 */
export function isEchoTranscript(transcript: string, currentlySpeaking: string): boolean {
  const normHeard = normaliseText(transcript);
  const normSpoken = normaliseText(currentlySpeaking);
  if (!normHeard || !normSpoken) {
    return false;
  }
  if (normHeard === normSpoken) {
    return true;
  }
  const heardTokens = tokenizeNormalised(normHeard);
  const spokenTokens = new Set(tokenizeNormalised(normSpoken));
  if (heardTokens.length === 0 || spokenTokens.size === 0) {
    return false;
  }
  if (heardTokens.length < 4) {
    return false;
  }
  if (normSpoken.includes(normHeard)) {
    return true;
  }
  let overlap = 0;
  for (const t of heardTokens) {
    if (spokenTokens.has(t)) {
      overlap++;
    }
  }
  return overlap / heardTokens.length >= 0.7 && overlap / spokenTokens.size >= 0.5;
}

export interface BargeInMonitor {
  start(): Promise<boolean>;
  stop(): void;
}

export function createVolumeBargeInMonitor(params: {
  onBargeIn: () => void;
}): BargeInMonitor {
  let stream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let timerId: ReturnType<typeof setInterval> | null = null;
  let aboveSince: number | null = null;
  let active = false;

  const stop = () => {
    active = false;
    aboveSince = null;
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      stream = null;
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
  };

  const start = async (): Promise<boolean> => {
    stop();
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function" ||
      typeof AudioContext === "undefined"
    ) {
      return false;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const data = new Uint8Array(analyser.fftSize);
      active = true;

      timerId = setInterval(() => {
        if (!active) return;
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const centered = (data[i]! - 128) / 128;
          sumSq += centered * centered;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const now = Date.now();
        if (rms >= BARGE_IN_VOLUME_THRESHOLD) {
          if (aboveSince === null) {
            aboveSince = now;
          } else if (now - aboveSince >= BARGE_IN_HOLD_MS) {
            stop();
            params.onBargeIn();
          }
        } else {
          aboveSince = null;
        }
      }, 50);

      return true;
    } catch {
      stop();
      return false;
    }
  };

  return { start, stop };
}
