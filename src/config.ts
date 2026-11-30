export const DEMO_TODAY = "2026-11-30" as const;
export const DEMO_TODAY_YEAR = 2026;
export const DEMO_TODAY_MONTH = 11;

export const CONFIDENCE_NOISE_MAX = 0.4;
export const CONFIDENCE_ACCEPT_MIN = 0.7;

export const SILENCE_TIMEOUT_MS = 6000;
export const SPEECH_END_QUIET_MS = 2000;
export const CHECKING_DELAY_MS = 2000;
export const GRIEVANCE_RECORD_MAX_MS = 30000;

export const TTS_RATE = 0.85;
export const TTS_WATCHDOG_MIN_MS = 4000;
export const TTS_WATCHDOG_MS_PER_WORD = 900;

export const BARGE_IN_HOLD_MS = 300;
export const BARGE_IN_VOLUME_THRESHOLD = 0.08;

export const MAX_SILENCE_ATTEMPTS = 3;
export const MAX_NOISE_ATTEMPTS = 2;
export const MAX_SCHEME_STATE_UNMATCHED = 2;
export const MAX_ACCENT_ATTEMPTS_BEFORE_LANG_SWITCH = 2;
export const MAX_CORRECTIONS = 3;
export const MAX_CONFIRM_LOW_CONFIDENCE = 2;
export const MAX_TOTAL_QUESTION_ATTEMPTS = 4;
export const MAX_GRIEVANCE_RE_RECORD = 1;

export const DEMO_HELPER_PHONE = "1800-000-0000 (DEMO)" as const;
