import type { StringKey } from "../strings/types";

export type Lang = "hi-IN" | "mr-IN" | "en-IN";

export type Scheme = "old-age" | "widow" | "disability";
export type IndianState = "maharashtra" | "uttar_pradesh" | "bihar";
export type YesNoUnknown = "yes" | "no" | "unknown";

export type ApplicationStatus = "SANCTIONED" | "PENDING";
export type PaymentStatus = "PAID" | "STOPPED" | "NONE";

export type ConversationState =
  | "IDLE"
  | "S0_GREETING"
  | "S1_PROBLEM"
  | "S2_COLLECT"
  | "S3_READBACK"
  | "S3_FIX_SELECT"
  | "S3_FIX_VALUE"
  | "S4_CHECKING"
  | "S5_CAUSE"
  | "S6_ACTION"
  | "S7_OFFER"
  | "S7_RECORD"
  | "S8_READBACK"
  | "S9_FOLLOWUP"
  | "S9_WEEK_LATER"
  | "S9_CLOSED"
  | "S10_HELPER";

export type QuestionSlot =
  | "scheme"
  | "state"
  | "everReceived"
  | "lastReceived"
  | "bankOrSimChanged"
  | "yearlyVerified";

export type FixableItem = "scheme" | "state" | "month";

export type CauseRuleId = 1 | 2 | 3 | 4 | 5;

export interface UserAnswers {
  scheme: Scheme | null;
  state: IndianState | null;
  everReceived: YesNoUnknown | null;
  lastReceived: string | "unknown" | null; // "YYYY-MM" | "unknown" | null
  bankOrSimChanged: YesNoUnknown | null;
  yearlyVerified: YesNoUnknown | null;
  passbookMissing: boolean;
}

export interface LookupRecord {
  profileId: string;
  scheme: Scheme;
  state: IndianState;
  application: ApplicationStatus;
  payment: PaymentStatus;
  nameMismatch: boolean;
}

export interface LookupOutcome {
  available: boolean;
  record: LookupRecord | null;
  reason?: string;
}

export interface CauseResult {
  ruleId: CauseRuleId;
  evidence: string[];
  lookupAvailable: boolean;
}

export interface RetryCounters {
  silenceCount: number;
  noiseCount: number;
  unmatchedSchemeStateCount: number;
  accentFailureCount: number;
  lowConfConfirmCount: number;
  totalQuestionAttempts: number;
}

export type PendingConfirmationKind =
  | { kind: "slot"; slot: QuestionSlot; value: string; displayValueKey?: StringKey; displayMonth?: string }
  | { kind: "yesno"; action: "S3_READBACK" | "S7_OFFER" | "S8_SEND" | "S9_WEEK_LATER" }
  | { kind: "langTie" };

export type ConfidenceBand = "noise" | "medium" | "high";

export interface ParsedUtterance {
  rawTranscript: string;
  redactedTranscript: string;
  confidence: number | null;
  band: ConfidenceBand;
  detectedLang: Lang | "tie" | "unknown";
  isAmbiguous: boolean;
  isFuzzy: boolean;
  globalIntent: "helper" | "repeat" | "change_lang" | null;
  targetLang?: Lang;
  yesNoUnknown?: YesNoUnknown;
  scheme?: Scheme;
  state?: IndianState;
  lastReceived?: string; // "YYYY-MM"
  needsYearConfirm?: boolean;
  passbookMissing?: boolean;
  fixItem?: FixableItem;
}

export interface SpeechMessage {
  key: StringKey;
  params?: Record<string, string>;
  lang?: Lang; // overrides context.lang (e.g. S0 starts in hi-IN)
}

export interface EngineContext {
  state: ConversationState;
  lang: Lang;
  langLocked: boolean;
  detectedLang: Lang | "tie" | "unknown";
  keypadMode: boolean;
  keypadReason: "retry_limit" | "mic_error" | "user" | null;
  currentSlot: QuestionSlot | null;
  fixTarget: FixableItem | null;
  answers: UserAnswers;
  counters: RetryCounters;
  correctionCount: number;
  grievanceReRecordCount: number;
  hasSpokenDemo: boolean;
  pendingConfirmation: PendingConfirmationKind | null;
  forceConfirmButtons: boolean;
  showOptionsHint: boolean;
  selectedProfileId: string | null;
  simulateLookupFailure: boolean;
  causeResult: CauseResult | null;
  grievanceWordsRedacted: string;
  referenceId: string | null;
  lastSpokenMessages: SpeechMessage[];
  lastConfidence: number | null;
}

export type EngineEvent =
  | { type: "START" }
  | { type: "SPEAK_COMPLETED" }
  | { type: "UTTERANCE"; parsed: ParsedUtterance }
  | { type: "STT_ERROR"; error: "silence" | "denied" | "unsupported" | "network" | "aborted" }
  | { type: "KEYPAD_YES" }
  | { type: "KEYPAD_NO" }
  | { type: "KEYPAD_UNKNOWN" }
  | { type: "KEYPAD_SELECT_SCHEME"; scheme: Scheme }
  | { type: "KEYPAD_SELECT_STATE"; indianState: IndianState }
  | { type: "KEYPAD_SELECT_MONTH"; month: string }
  | { type: "KEYPAD_SELECT_FIX_ITEM"; item: FixableItem }
  | { type: "KEYPAD_SELECT_LANG"; lang: Lang }
  | { type: "KEYPAD_SKIP_RECORDING" }
  | { type: "RECORDING_COMPLETED"; redactedTranscript: string }
  | { type: "LOOKUP_COMPLETED"; outcome: LookupOutcome }
  | { type: "SIMULATE_WEEK_LATER" }
  | { type: "REPEAT" }
  | { type: "HELPER" }
  | { type: "SET_LANG"; lang: Lang }
  | { type: "TOGGLE_KEYPAD"; enabled: boolean }
  | { type: "SET_PROFILE"; profileId: string | null }
  | { type: "SET_SIMULATE_LOOKUP_FAILURE"; enabled: boolean }
  | { type: "RESET" };

export type CardType =
  | "START"
  | "CONVERSATION"
  | "CHECKING"
  | "ACTION"
  | "RECORDING"
  | "GRIEVANCE"
  | "FOLLOWUP"
  | "CLOSED"
  | "HELPER";

export type EngineEffect =
  | { type: "SPEAK"; messages: SpeechMessage[] }
  | { type: "LISTEN"; mode: "single" | "continuous"; maxMs?: number }
  | { type: "STOP_LISTEN" }
  | { type: "LOOKUP"; scheme: Scheme; state: IndianState; profileId: string | null; simulateFailure: boolean }
  | { type: "SHOW_CARD"; card: CardType }
  | { type: "SAVE_CASE"; referenceId: string; summary: string; followUpPending: boolean };

export interface EngineStepResult {
  context: EngineContext;
  effects: EngineEffect[];
}

export interface EngineDeps {
  now: () => number;
  random: () => number;
}
