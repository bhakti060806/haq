import {
  MAX_ACCENT_ATTEMPTS_BEFORE_LANG_SWITCH,
  MAX_CONFIRM_LOW_CONFIDENCE,
  MAX_NOISE_ATTEMPTS,
  MAX_SCHEME_STATE_UNMATCHED,
  MAX_SILENCE_ATTEMPTS,
  MAX_TOTAL_QUESTION_ATTEMPTS
} from "../config";
import type { Lang, RetryCounters } from "./types";

export function createInitialCounters(): RetryCounters {
  return {
    silenceCount: 0,
    noiseCount: 0,
    unmatchedSchemeStateCount: 0,
    accentFailureCount: 0,
    lowConfConfirmCount: 0,
    totalQuestionAttempts: 0
  };
}

export function nextLanguageInCycle(current: Lang): Lang {
  if (current === "hi-IN") return "mr-IN";
  if (current === "mr-IN") return "en-IN";
  return "hi-IN";
}

export type LadderAction =
  | { type: "RETRY_SILENCE" }
  | { type: "RETRY_NOISE" }
  | { type: "RETRY_SCHEME_STATE_OPTIONS" }
  | { type: "RETRY_ACCENT"; switchLangTo?: Lang }
  | { type: "FORCE_CONFIRM_BUTTONS" }
  | { type: "TO_KEYPAD"; reason: "retry_limit" | "mic_error" }
  | { type: "TO_HELPER" };

export function handleSilenceFailure(counters: RetryCounters): {
  counters: RetryCounters;
  action: LadderAction;
} {
  const next: RetryCounters = {
    ...counters,
    silenceCount: counters.silenceCount + 1,
    totalQuestionAttempts: counters.totalQuestionAttempts + 1
  };
  if (
    next.silenceCount >= MAX_SILENCE_ATTEMPTS ||
    next.totalQuestionAttempts >= MAX_TOTAL_QUESTION_ATTEMPTS
  ) {
    return { counters: next, action: { type: "TO_KEYPAD", reason: "retry_limit" } };
  }
  return { counters: next, action: { type: "RETRY_SILENCE" } };
}

export function handleNoiseFailure(counters: RetryCounters): {
  counters: RetryCounters;
  action: LadderAction;
} {
  const next: RetryCounters = {
    ...counters,
    noiseCount: counters.noiseCount + 1,
    totalQuestionAttempts: counters.totalQuestionAttempts + 1
  };
  if (
    next.noiseCount >= MAX_NOISE_ATTEMPTS ||
    next.totalQuestionAttempts >= MAX_TOTAL_QUESTION_ATTEMPTS
  ) {
    return { counters: next, action: { type: "TO_KEYPAD", reason: "retry_limit" } };
  }
  return { counters: next, action: { type: "RETRY_NOISE" } };
}

export function handleSchemeStateUnmatched(counters: RetryCounters): {
  counters: RetryCounters;
  action: LadderAction;
} {
  const next: RetryCounters = {
    ...counters,
    unmatchedSchemeStateCount: counters.unmatchedSchemeStateCount + 1,
    totalQuestionAttempts: counters.totalQuestionAttempts + 1
  };
  // Scheme or state unmatched: try twice (2nd attempt shows options aloud & on screen), then S10.
  if (next.unmatchedSchemeStateCount >= MAX_SCHEME_STATE_UNMATCHED) {
    return { counters: next, action: { type: "TO_HELPER" } };
  }
  if (next.totalQuestionAttempts >= MAX_TOTAL_QUESTION_ATTEMPTS) {
    return { counters: next, action: { type: "TO_KEYPAD", reason: "retry_limit" } };
  }
  return { counters: next, action: { type: "RETRY_SCHEME_STATE_OPTIONS" } };
}

export function handleAccentFailure(
  counters: RetryCounters,
  currentLang: Lang
): {
  counters: RetryCounters;
  action: LadderAction;
} {
  const next: RetryCounters = {
    ...counters,
    accentFailureCount: counters.accentFailureCount + 1,
    totalQuestionAttempts: counters.totalQuestionAttempts + 1
  };
  if (next.totalQuestionAttempts >= MAX_TOTAL_QUESTION_ATTEMPTS) {
    return { counters: next, action: { type: "TO_KEYPAD", reason: "retry_limit" } };
  }
  if (next.accentFailureCount === MAX_ACCENT_ATTEMPTS_BEFORE_LANG_SWITCH) {
    return {
      counters: next,
      action: { type: "RETRY_ACCENT", switchLangTo: nextLanguageInCycle(currentLang) }
    };
  }
  if (next.accentFailureCount > MAX_ACCENT_ATTEMPTS_BEFORE_LANG_SWITCH) {
    return { counters: next, action: { type: "TO_KEYPAD", reason: "retry_limit" } };
  }
  return { counters: next, action: { type: "RETRY_ACCENT" } };
}

export function handleLowConfidenceConfirmation(counters: RetryCounters): {
  counters: RetryCounters;
  action: LadderAction;
} {
  const next: RetryCounters = {
    ...counters,
    lowConfConfirmCount: counters.lowConfConfirmCount + 1,
    totalQuestionAttempts: counters.totalQuestionAttempts + 1
  };
  if (
    next.lowConfConfirmCount >= MAX_CONFIRM_LOW_CONFIDENCE ||
    next.totalQuestionAttempts >= MAX_TOTAL_QUESTION_ATTEMPTS
  ) {
    return { counters: next, action: { type: "FORCE_CONFIRM_BUTTONS" } };
  }
  return { counters: next, action: { type: "RETRY_ACCENT" } };
}
