import {
  GRIEVANCE_RECORD_MAX_MS,
  MAX_CORRECTIONS,
  MAX_GRIEVANCE_RE_RECORD
} from "../config";
import type { StringKey } from "../strings/types";
import {
  createInitialCounters,
  handleAccentFailure,
  handleLowConfidenceConfirmation,
  handleNoiseFailure,
  handleSchemeStateUnmatched,
  handleSilenceFailure
} from "./errorLadder";
import { evaluateCauseRules } from "./rules";
import type {
  CauseRuleId,
  EngineContext,
  EngineDeps,
  EngineEvent,
  EngineStepResult,
  FixableItem,
  IndianState,
  Lang,
  ParsedUtterance,
  QuestionSlot,
  Scheme,
  SpeechMessage,
  UserAnswers,
  YesNoUnknown
} from "./types";

export function schemeToStringKey(scheme: Scheme): StringKey {
  switch (scheme) {
    case "old-age":
      return "schemeOldAge";
    case "widow":
      return "schemeWidow";
    case "disability":
      return "schemeDisability";
  }
}

export function stateToStringKey(state: IndianState): StringKey {
  switch (state) {
    case "maharashtra":
      return "stateMaharashtra";
    case "uttar_pradesh":
      return "stateUttarPradesh";
    case "bihar":
      return "stateBihar";
  }
}

export function monthToStringKey(yearMonth: string | "unknown" | null): StringKey {
  if (!yearMonth || yearMonth === "unknown") {
    return "unknownLabel";
  }
  const mm = yearMonth.slice(5, 7);
  switch (mm) {
    case "01": return "month01";
    case "02": return "month02";
    case "03": return "month03";
    case "04": return "month04";
    case "05": return "month05";
    case "06": return "month06";
    case "07": return "month07";
    case "08": return "month08";
    case "09": return "month09";
    case "10": return "month10";
    case "11": return "month11";
    case "12": return "month12";
    default: return "unknownLabel";
  }
}

export function causeToStringKey(ruleId: CauseRuleId): StringKey {
  switch (ruleId) {
    case 1: return "cause1";
    case 2: return "cause2";
    case 3: return "cause3";
    case 4: return "cause4";
    case 5: return "cause5";
  }
}

export function actionToStringKey(ruleId: CauseRuleId): StringKey {
  switch (ruleId) {
    case 1: return "action1";
    case 2: return "action2";
    case 3: return "action3";
    case 4: return "action4";
    case 5: return "helper";
  }
}

export function createInitialAnswers(): UserAnswers {
  return {
    scheme: null,
    state: null,
    everReceived: null,
    lastReceived: null,
    bankOrSimChanged: null,
    yearlyVerified: null,
    passbookMissing: false
  };
}

export function createInitialContext(): EngineContext {
  return {
    state: "IDLE",
    lang: "hi-IN",
    langLocked: false,
    detectedLang: "unknown",
    keypadMode: false,
    keypadReason: null,
    currentSlot: null,
    fixTarget: null,
    answers: createInitialAnswers(),
    counters: createInitialCounters(),
    correctionCount: 0,
    grievanceReRecordCount: 0,
    hasSpokenDemo: false,
    pendingConfirmation: null,
    forceConfirmButtons: false,
    showOptionsHint: false,
    selectedProfileId: null,
    simulateLookupFailure: false,
    causeResult: null,
    grievanceWordsRedacted: "",
    referenceId: null,
    lastSpokenMessages: [],
    lastConfidence: null
  };
}

export function getNextMissingSlot(answers: UserAnswers): QuestionSlot | null {
  if (answers.scheme === null) return "scheme";
  if (answers.state === null) return "state";
  if (answers.everReceived === null) return "everReceived";
  if (answers.everReceived !== "no" && answers.lastReceived === null) return "lastReceived";
  if (answers.bankOrSimChanged === null) return "bankOrSimChanged";
  if (answers.everReceived !== "no" && answers.yearlyVerified === null) return "yearlyVerified";
  return null;
}

function slotPromptKey(slot: QuestionSlot, showOptionsHint: boolean): StringKey {
  switch (slot) {
    case "scheme":
      return showOptionsHint ? "askSchemeOptions" : "askScheme";
    case "state":
      return showOptionsHint ? "askStateOptions" : "askState";
    case "everReceived":
      return "askEver";
    case "lastReceived":
      return "askLast";
    case "bankOrSimChanged":
      return "askBank";
    case "yearlyVerified":
      return "askVerify";
  }
}

function buildReadbackMessage(answers: UserAnswers): SpeechMessage {
  const schemeKey = answers.scheme ? schemeToStringKey(answers.scheme) : "unknownLabel";
  const stateKey = answers.state ? stateToStringKey(answers.state) : "unknownLabel";
  if (answers.everReceived === "no") {
    return {
      key: "readbackNever",
      params: { scheme: `@key:${schemeKey}`, state: `@key:${stateKey}` }
    };
  }
  const monthKey = monthToStringKey(answers.lastReceived);
  return {
    key: "readback",
    params: {
      scheme: `@key:${schemeKey}`,
      state: `@key:${stateKey}`,
      month: `@key:${monthKey}`
    }
  };
}

function buildGrievanceMessages(answers: UserAnswers, causeResult: CauseRuleId): SpeechMessage[] {
  const schemeKey = answers.scheme ? schemeToStringKey(answers.scheme) : "unknownLabel";
  const stateKey = answers.state ? stateToStringKey(answers.state) : "unknownLabel";
  const line1: SpeechMessage = {
    key: "grievanceLine1",
    params: { scheme: `@key:${schemeKey}`, state: `@key:${stateKey}` }
  };
  const line2: SpeechMessage =
    answers.everReceived === "no"
      ? { key: "grievanceLine2Never" }
      : {
          key: "grievanceLine2Stopped",
          params: { month: `@key:${monthToStringKey(answers.lastReceived)}` }
        };
  const line3: SpeechMessage =
    answers.everReceived === "no"
      ? { key: "grievanceLine3Start", params: { cause: `@phrase:${causeToStringKey(causeResult)}` } }
      : { key: "grievanceLine3Restore", params: { cause: `@phrase:${causeToStringKey(causeResult)}` } };

  return [line1, line2, line3, { key: "confirmSend" }];
}

function generateReferenceId(random: () => number): string {
  const num = Math.floor(1000 + random() * 9000);
  const clamped = Math.min(9999, Math.max(1000, num));
  return `HQ-2026-${clamped}`;
}

function buildCaseSummary(context: EngineContext): string {
  const scheme = context.answers.scheme ?? "unknown";
  const state = context.answers.state ?? "unknown";
  const last =
    context.answers.everReceived === "no"
      ? "never_received"
      : (context.answers.lastReceived ?? "unknown");
  const rule = context.causeResult ? `rule_${context.causeResult.ruleId}` : "unclassified";
  const ref = context.referenceId ?? "none";
  return `scheme=${scheme}; state=${state}; last=${last}; cause=${rule}; ref=${ref}`;
}

function transitionToHelper(context: EngineContext): EngineStepResult {
  const messages: SpeechMessage[] = [{ key: "helper" }];
  return {
    context: {
      ...context,
      state: "S10_HELPER",
      pendingConfirmation: null,
      forceConfirmButtons: false,
      showOptionsHint: false,
      counters: createInitialCounters(),
      lastSpokenMessages: messages
    },
    effects: [{ type: "STOP_LISTEN" }, { type: "SPEAK", messages }, { type: "SHOW_CARD", card: "HELPER" }]
  };
}

function transitionToChecking(context: EngineContext): EngineStepResult {
  const scheme = context.answers.scheme;
  const indianState = context.answers.state;
  if (!scheme || !indianState) {
    return transitionToHelper(context);
  }
  const messages: SpeechMessage[] = context.hasSpokenDemo
    ? [{ key: "checking" }]
    : [{ key: "checking" }, { key: "demo" }];

  return {
    context: {
      ...context,
      state: "S4_CHECKING",
      hasSpokenDemo: true,
      pendingConfirmation: null,
      forceConfirmButtons: false,
      showOptionsHint: false,
      counters: createInitialCounters(),
      lastSpokenMessages: messages
    },
    effects: [
      { type: "STOP_LISTEN" },
      { type: "SPEAK", messages },
      { type: "SHOW_CARD", card: "CHECKING" },
      {
        type: "LOOKUP",
        scheme,
        state: indianState,
        profileId: context.selectedProfileId,
        simulateFailure: context.simulateLookupFailure
      }
    ]
  };
}

function enterNextCollectOrReadback(context: EngineContext): EngineStepResult {
  const nextSlot = getNextMissingSlot(context.answers);
  if (nextSlot === null) {
    const messages = [buildReadbackMessage(context.answers)];
    return {
      context: {
        ...context,
        state: "S3_READBACK",
        currentSlot: null,
        fixTarget: null,
        pendingConfirmation: null,
        forceConfirmButtons: false,
        showOptionsHint: false,
        counters: createInitialCounters(),
        lastSpokenMessages: messages
      },
      effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "CONVERSATION" }]
    };
  }

  const messages: SpeechMessage[] = [{ key: slotPromptKey(nextSlot, false) }];
  return {
    context: {
      ...context,
      state: "S2_COLLECT",
      currentSlot: nextSlot,
      fixTarget: null,
      pendingConfirmation: null,
      forceConfirmButtons: false,
      showOptionsHint: false,
      counters: createInitialCounters(),
      lastSpokenMessages: messages
    },
    effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "CONVERSATION" }]
  };
}

function enterReadbackAfterFix(context: EngineContext): EngineStepResult {
  const messages = [buildReadbackMessage(context.answers)];
  return {
    context: {
      ...context,
      state: "S3_READBACK",
      currentSlot: null,
      fixTarget: null,
      pendingConfirmation: null,
      forceConfirmButtons: false,
      showOptionsHint: false,
      counters: createInitialCounters(),
      lastSpokenMessages: messages
    },
    effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "CONVERSATION" }]
  };
}

function currentPromptMessages(context: EngineContext): SpeechMessage[] {
  if (context.pendingConfirmation) {
    if (context.pendingConfirmation.kind === "langTie") {
      return [{ key: "askLang" }];
    }
    if (context.pendingConfirmation.kind === "slot") {
      const valueToken = context.pendingConfirmation.displayValueKey
        ? `@key:${context.pendingConfirmation.displayValueKey}`
        : (context.pendingConfirmation.displayMonth ?? context.pendingConfirmation.value);
      return [{ key: "confirmItem", params: { value: valueToken } }];
    }
  }
  switch (context.state) {
    case "S0_GREETING":
    case "S1_PROBLEM":
      return [{ key: "s0Greeting", lang: "hi-IN" }];
    case "S2_COLLECT":
      return context.currentSlot
        ? [{ key: slotPromptKey(context.currentSlot, context.showOptionsHint) }]
        : [{ key: "askScheme" }];
    case "S3_READBACK":
      return [buildReadbackMessage(context.answers)];
    case "S3_FIX_SELECT":
      return [{ key: "askWhichWrong" }];
    case "S3_FIX_VALUE":
      return context.currentSlot
        ? [{ key: slotPromptKey(context.currentSlot, context.showOptionsHint) }]
        : [{ key: "askScheme" }];
    case "S7_OFFER":
      return [{ key: "offerComplaint" }];
    case "S7_RECORD":
      return [{ key: "recordingPrompt" }];
    case "S8_READBACK":
      return buildGrievanceMessages(context.answers, context.causeResult?.ruleId ?? 5);
    case "S9_FOLLOWUP":
      return [{ key: "followUp" }];
    case "S9_WEEK_LATER":
      return [{ key: "askArrived" }];
    case "S10_HELPER":
      return [{ key: "helper" }];
    default:
      return context.lastSpokenMessages;
  }
}

function switchToKeypad(
  context: EngineContext,
  reason: "retry_limit" | "mic_error",
  announceKey?: StringKey
): EngineStepResult {
  const messages: SpeechMessage[] = announceKey ? [{ key: announceKey }] : [];
  return {
    context: {
      ...context,
      keypadMode: true,
      keypadReason: reason,
      pendingConfirmation: null,
      forceConfirmButtons: false,
      lastSpokenMessages: messages.length > 0 ? messages : context.lastSpokenMessages
    },
    effects: [
      { type: "STOP_LISTEN" },
      ...(messages.length > 0 ? [{ type: "SPEAK" as const, messages }] : [])
    ]
  };
}

function isListeningState(state: EngineContext["state"]): boolean {
  return (
    state === "S1_PROBLEM" ||
    state === "S2_COLLECT" ||
    state === "S3_READBACK" ||
    state === "S3_FIX_SELECT" ||
    state === "S3_FIX_VALUE" ||
    state === "S7_OFFER" ||
    state === "S7_RECORD" ||
    state === "S8_READBACK" ||
    state === "S9_WEEK_LATER"
  );
}

function applySlotValue(
  answers: UserAnswers,
  slot: QuestionSlot,
  value: string
): UserAnswers {
  switch (slot) {
    case "scheme":
      return { ...answers, scheme: value as Scheme };
    case "state":
      return { ...answers, state: value as IndianState };
    case "everReceived":
      return { ...answers, everReceived: value as YesNoUnknown };
    case "lastReceived":
      return { ...answers, lastReceived: value };
    case "bankOrSimChanged":
      return { ...answers, bankOrSimChanged: value as YesNoUnknown };
    case "yearlyVerified":
      return { ...answers, yearlyVerified: value as YesNoUnknown };
  }
}

function advanceAfterSlotCommit(context: EngineContext, updatedAnswers: UserAnswers): EngineStepResult {
  const nextCtx: EngineContext = {
    ...context,
    answers: updatedAnswers,
    pendingConfirmation: null,
    forceConfirmButtons: false,
    showOptionsHint: false,
    counters: createInitialCounters()
  };
  if (context.state === "S3_FIX_VALUE") {
    return enterReadbackAfterFix(nextCtx);
  }
  return enterNextCollectOrReadback(nextCtx);
}

function handleFailureByLadder(
  context: EngineContext,
  kind: "noise" | "unmatched_scheme_state" | "accent"
): EngineStepResult {
  if (kind === "noise") {
    const res = handleNoiseFailure(context.counters);
    if (res.action.type === "TO_KEYPAD") {
      return switchToKeypad({ ...context, counters: res.counters }, res.action.reason, "noise");
    }
    const messages: SpeechMessage[] = [{ key: "noise" }];
    return {
      context: { ...context, counters: res.counters, lastSpokenMessages: messages },
      effects: [{ type: "SPEAK", messages }]
    };
  }

  if (kind === "unmatched_scheme_state") {
    const res = handleSchemeStateUnmatched(context.counters);
    if (res.action.type === "TO_HELPER") {
      return transitionToHelper({ ...context, counters: res.counters });
    }
    if (res.action.type === "TO_KEYPAD") {
      return switchToKeypad({ ...context, counters: res.counters }, res.action.reason);
    }
    const promptKey = context.currentSlot
      ? slotPromptKey(context.currentSlot, true)
      : "askSchemeOptions";
    const messages: SpeechMessage[] = [{ key: promptKey }];
    return {
      context: {
        ...context,
        counters: res.counters,
        showOptionsHint: true,
        lastSpokenMessages: messages
      },
      effects: [{ type: "SPEAK", messages }]
    };
  }

  const res = handleAccentFailure(context.counters, context.lang);
  if (res.action.type === "TO_KEYPAD") {
    return switchToKeypad({ ...context, counters: res.counters }, res.action.reason, "notUnderstood");
  }
  const nextLang = res.action.type === "RETRY_ACCENT" && res.action.switchLangTo
    ? res.action.switchLangTo
    : context.lang;
  const promptMessages = currentPromptMessages({ ...context, lang: nextLang });
  const messages: SpeechMessage[] =
    res.action.type === "RETRY_ACCENT" && res.action.switchLangTo
      ? [{ key: "notUnderstood", lang: nextLang }, ...promptMessages.map((m) => ({ ...m, lang: nextLang }))]
      : [{ key: "notUnderstood" }, ...promptMessages];

  return {
    context: {
      ...context,
      lang: nextLang,
      counters: res.counters,
      lastSpokenMessages: messages
    },
    effects: [{ type: "SPEAK", messages }]
  };
}

function handleYesNoDecision(
  context: EngineContext,
  decision: "yes" | "no",
  deps: EngineDeps
): EngineStepResult {
  if (context.state === "S3_READBACK") {
    if (decision === "yes") {
      return transitionToChecking(context);
    }
    const nextCorrections = context.correctionCount + 1;
    if (nextCorrections >= MAX_CORRECTIONS) {
      return transitionToHelper({ ...context, correctionCount: nextCorrections });
    }
    const messages: SpeechMessage[] = [{ key: "askWhichWrong" }];
    return {
      context: {
        ...context,
        state: "S3_FIX_SELECT",
        correctionCount: nextCorrections,
        pendingConfirmation: null,
        forceConfirmButtons: false,
        counters: createInitialCounters(),
        lastSpokenMessages: messages
      },
      effects: [{ type: "SPEAK", messages }]
    };
  }

  if (context.state === "S7_OFFER") {
    if (decision === "no") {
      const messages: SpeechMessage[] = [{ key: "followUp" }];
      return {
        context: {
          ...context,
          state: "S9_FOLLOWUP",
          pendingConfirmation: null,
          forceConfirmButtons: false,
          counters: createInitialCounters(),
          lastSpokenMessages: messages
        },
        effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "FOLLOWUP" }]
      };
    }
    const messages: SpeechMessage[] = [{ key: "recordingPrompt" }];
    return {
      context: {
        ...context,
        state: "S7_RECORD",
        pendingConfirmation: null,
        forceConfirmButtons: false,
        counters: createInitialCounters(),
        lastSpokenMessages: messages
      },
      effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "RECORDING" }]
    };
  }

  if (context.state === "S8_READBACK") {
    if (decision === "yes") {
      const ref = generateReferenceId(deps.random);
      const nextCtx: EngineContext = {
        ...context,
        referenceId: ref,
        state: "S9_FOLLOWUP",
        pendingConfirmation: null,
        forceConfirmButtons: false,
        counters: createInitialCounters()
      };
      const summary = buildCaseSummary(nextCtx);
      const messages: SpeechMessage[] = [
        { key: "sent", params: { ref } },
        { key: "followUp" }
      ];
      return {
        context: { ...nextCtx, lastSpokenMessages: messages },
        effects: [
          { type: "SAVE_CASE", referenceId: ref, summary, followUpPending: true },
          { type: "SPEAK", messages },
          { type: "SHOW_CARD", card: "FOLLOWUP" }
        ]
      };
    }

    // decision === "no"
    if (context.grievanceReRecordCount < MAX_GRIEVANCE_RE_RECORD) {
      const messages: SpeechMessage[] = [{ key: "offerReRecord" }, { key: "recordingPrompt" }];
      return {
        context: {
          ...context,
          state: "S7_RECORD",
          grievanceReRecordCount: context.grievanceReRecordCount + 1,
          pendingConfirmation: null,
          forceConfirmButtons: false,
          counters: createInitialCounters(),
          lastSpokenMessages: messages
        },
        effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "RECORDING" }]
      };
    }
    return transitionToHelper(context);
  }

  if (context.state === "S9_WEEK_LATER") {
    if (decision === "yes") {
      const messages: SpeechMessage[] = [{ key: "closedWarm" }];
      return {
        context: {
          ...context,
          state: "S9_CLOSED",
          pendingConfirmation: null,
          forceConfirmButtons: false,
          counters: createInitialCounters(),
          lastSpokenMessages: messages
        },
        effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "CLOSED" }]
      };
    }
    return transitionToHelper(context);
  }

  return { context, effects: [] };
}

function handleUtterance(
  context: EngineContext,
  parsed: ParsedUtterance,
  deps: EngineDeps
): EngineStepResult {
  // Global intents always win in every active state
  if (parsed.globalIntent === "helper") {
    return transitionToHelper({ ...context, lastConfidence: parsed.confidence });
  }
  if (parsed.globalIntent === "repeat") {
    const messages = context.lastSpokenMessages.length > 0 ? context.lastSpokenMessages : currentPromptMessages(context);
    return {
      context: { ...context, lastConfidence: parsed.confidence },
      effects: [{ type: "STOP_LISTEN" }, { type: "SPEAK", messages }]
    };
  }
  if (parsed.globalIntent === "change_lang" && parsed.targetLang) {
    const newLang = parsed.targetLang;
    const nextCtx: EngineContext = {
      ...context,
      lang: newLang,
      langLocked: true,
      detectedLang: newLang,
      lastConfidence: parsed.confidence
    };
    const prompt = currentPromptMessages(nextCtx).map((m) => ({ ...m, lang: newLang }));
    const messages: SpeechMessage[] = [{ key: "langSwitched", lang: newLang }, ...prompt];
    return {
      context: { ...nextCtx, lastSpokenMessages: messages },
      effects: [{ type: "STOP_LISTEN" }, { type: "SPEAK", messages }]
    };
  }

  // If currently in S0_GREETING, treat speech as barge-in into S1_PROBLEM
  const activeContext: EngineContext =
    context.state === "S0_GREETING" ? { ...context, state: "S1_PROBLEM" } : context;

  // Noise band (< 0.4 and > 0)
  if (parsed.band === "noise") {
    return handleFailureByLadder(
      {
        ...activeContext,
        detectedLang: parsed.detectedLang,
        lastConfidence: parsed.confidence
      },
      "noise"
    );
  }

  // Update language detection if not yet locked
  let updatedLang: Lang = activeContext.lang;
  let updatedLocked = activeContext.langLocked;
  if (!activeContext.langLocked) {
    if (parsed.detectedLang === "hi-IN" || parsed.detectedLang === "mr-IN" || parsed.detectedLang === "en-IN") {
      updatedLang = parsed.detectedLang;
      updatedLocked = true;
    }
  }

  const baseCtx: EngineContext = {
    ...activeContext,
    lang: updatedLang,
    langLocked: updatedLocked,
    detectedLang: parsed.detectedLang,
    lastConfidence: parsed.confidence
  };

  // Ambiguous answer (e.g. "haan nahi" or two schemes)
  if (parsed.isAmbiguous) {
    if (
      (baseCtx.state === "S2_COLLECT" || baseCtx.state === "S3_FIX_VALUE") &&
      (baseCtx.currentSlot === "scheme" || baseCtx.currentSlot === "state")
    ) {
      return handleFailureByLadder(baseCtx, "unmatched_scheme_state");
    }
    return handleFailureByLadder(baseCtx, "accent");
  }

  // Pending confirmation handling
  if (baseCtx.pendingConfirmation) {
    const pending = baseCtx.pendingConfirmation;

    if (pending.kind === "langTie") {
      if (parsed.detectedLang === "hi-IN" || parsed.detectedLang === "mr-IN") {
        const chosenLang = parsed.detectedLang;
        const nextCtx: EngineContext = {
          ...baseCtx,
          lang: chosenLang,
          langLocked: true,
          pendingConfirmation: null,
          counters: createInitialCounters()
        };
        return enterNextCollectOrReadback(nextCtx);
      }
      return handleFailureByLadder(baseCtx, "accent");
    }

    if (parsed.yesNoUnknown === "yes" || parsed.yesNoUnknown === "no") {
      if (parsed.band === "high") {
        if (pending.kind === "slot") {
          if (parsed.yesNoUnknown === "yes") {
            const updatedAnswers = applySlotValue(baseCtx.answers, pending.slot, pending.value);
            return advanceAfterSlotCommit(baseCtx, updatedAnswers);
          }
          // User rejected the medium-confidence / fuzzy candidate
          const cleared: EngineContext = {
            ...baseCtx,
            pendingConfirmation: null,
            forceConfirmButtons: false
          };
          if (pending.slot === "scheme" || pending.slot === "state") {
            return handleFailureByLadder({ ...cleared, currentSlot: pending.slot }, "unmatched_scheme_state");
          }
          return handleFailureByLadder(cleared, "accent");
        }
        // pending.kind === "yesno"
        return handleYesNoDecision(baseCtx, parsed.yesNoUnknown, deps);
      }

      // Confirmation answer itself had medium confidence (< 0.7)
      const ladder = handleLowConfidenceConfirmation(baseCtx.counters);
      if (ladder.action.type === "FORCE_CONFIRM_BUTTONS") {
        return {
          context: {
            ...baseCtx,
            counters: ladder.counters,
            forceConfirmButtons: true,
            keypadMode: true,
            keypadReason: "retry_limit"
          },
          effects: [{ type: "STOP_LISTEN" }]
        };
      }
      const messages = currentPromptMessages(baseCtx);
      return {
        context: { ...baseCtx, counters: ladder.counters, lastSpokenMessages: messages },
        effects: [{ type: "SPEAK", messages }]
      };
    }

    return handleFailureByLadder(baseCtx, "accent");
  }

  // S1_PROBLEM: extract any mentioned slots (only commit high-confidence non-fuzzy slots)
  if (baseCtx.state === "S1_PROBLEM") {
    if (!baseCtx.langLocked && parsed.detectedLang === "tie") {
      // Save any high-confidence extracted slots before resolving tie
      let mergedAnswers = baseCtx.answers;
      if (parsed.band === "high" && !parsed.isFuzzy) {
        if (parsed.scheme) mergedAnswers = { ...mergedAnswers, scheme: parsed.scheme };
        if (parsed.state) mergedAnswers = { ...mergedAnswers, state: parsed.state };
        if (parsed.lastReceived && !parsed.needsYearConfirm) {
          mergedAnswers = { ...mergedAnswers, everReceived: "yes", lastReceived: parsed.lastReceived };
        }
        if (parsed.passbookMissing) mergedAnswers = { ...mergedAnswers, passbookMissing: true };
      }
      const messages: SpeechMessage[] = [{ key: "askLang" }];
      return {
        context: {
          ...baseCtx,
          answers: mergedAnswers,
          pendingConfirmation: { kind: "langTie" },
          lastSpokenMessages: messages
        },
        effects: [{ type: "SPEAK", messages }]
      };
    }

    let mergedAnswers = baseCtx.answers;
    if (parsed.passbookMissing) {
      mergedAnswers = { ...mergedAnswers, passbookMissing: true };
    }

    const hasAnyExtractedSlot = Boolean(
      parsed.scheme || parsed.state || parsed.lastReceived || parsed.yesNoUnknown || parsed.passbookMissing
    );

    if (parsed.band === "medium" && hasAnyExtractedSlot) {
      // Confirm the primary extracted slot instead of acting blindly on medium confidence
      if (parsed.scheme) {
        const key = schemeToStringKey(parsed.scheme);
        const messages: SpeechMessage[] = [{ key: "confirmItem", params: { value: `@key:${key}` } }];
        return {
          context: {
            ...baseCtx,
            answers: mergedAnswers,
            pendingConfirmation: {
              kind: "slot",
              slot: "scheme",
              value: parsed.scheme,
              displayValueKey: key
            },
            lastSpokenMessages: messages
          },
          effects: [{ type: "SPEAK", messages }]
        };
      }
      if (parsed.state) {
        const key = stateToStringKey(parsed.state);
        const messages: SpeechMessage[] = [{ key: "confirmItem", params: { value: `@key:${key}` } }];
        return {
          context: {
            ...baseCtx,
            answers: mergedAnswers,
            pendingConfirmation: {
              kind: "slot",
              slot: "state",
              value: parsed.state,
              displayValueKey: key
            },
            lastSpokenMessages: messages
          },
          effects: [{ type: "SPEAK", messages }]
        };
      }
      if (parsed.lastReceived) {
        const monthKey = monthToStringKey(parsed.lastReceived);
        const messages: SpeechMessage[] = [{ key: "confirmItem", params: { value: `@key:${monthKey}` } }];
        return {
          context: {
            ...baseCtx,
            answers: { ...mergedAnswers, everReceived: "yes" },
            pendingConfirmation: {
              kind: "slot",
              slot: "lastReceived",
              value: parsed.lastReceived,
              displayValueKey: monthKey
            },
            lastSpokenMessages: messages
          },
          effects: [{ type: "SPEAK", messages }]
        };
      }
    }

    if (parsed.band === "medium" && !hasAnyExtractedSlot) {
      return handleFailureByLadder(baseCtx, "accent");
    }

    // High confidence S1 extraction
    if (parsed.scheme && !parsed.isFuzzy) {
      mergedAnswers = { ...mergedAnswers, scheme: parsed.scheme };
    }
    if (parsed.state && !parsed.isFuzzy) {
      mergedAnswers = { ...mergedAnswers, state: parsed.state };
    }
    if (parsed.lastReceived && !parsed.needsYearConfirm) {
      mergedAnswers = { ...mergedAnswers, everReceived: "yes", lastReceived: parsed.lastReceived };
    }
    if (parsed.yesNoUnknown === "no" && parsed.rawTranscript.trim().length > 0 && mergedAnswers.everReceived === null) {
      // Only set everReceived if user explicitly said never received; handled by NLU or S2
    }

    return enterNextCollectOrReadback({ ...baseCtx, answers: mergedAnswers });
  }

  // S2_COLLECT & S3_FIX_VALUE: collect single currentSlot
  if (baseCtx.state === "S2_COLLECT" || baseCtx.state === "S3_FIX_VALUE") {
    const slot = baseCtx.currentSlot;
    if (!slot) {
      return enterNextCollectOrReadback(baseCtx);
    }

    if (slot === "scheme") {
      if (parsed.scheme) {
        if (parsed.band === "high" && !parsed.isFuzzy) {
          return advanceAfterSlotCommit(baseCtx, applySlotValue(baseCtx.answers, "scheme", parsed.scheme));
        }
        const key = schemeToStringKey(parsed.scheme);
        const messages: SpeechMessage[] = [{ key: "confirmItem", params: { value: `@key:${key}` } }];
        return {
          context: {
            ...baseCtx,
            pendingConfirmation: { kind: "slot", slot: "scheme", value: parsed.scheme, displayValueKey: key },
            lastSpokenMessages: messages
          },
          effects: [{ type: "SPEAK", messages }]
        };
      }
      return handleFailureByLadder(baseCtx, "unmatched_scheme_state");
    }

    if (slot === "state") {
      if (parsed.state) {
        if (parsed.band === "high" && !parsed.isFuzzy) {
          return advanceAfterSlotCommit(baseCtx, applySlotValue(baseCtx.answers, "state", parsed.state));
        }
        const key = stateToStringKey(parsed.state);
        const messages: SpeechMessage[] = [{ key: "confirmItem", params: { value: `@key:${key}` } }];
        return {
          context: {
            ...baseCtx,
            pendingConfirmation: { kind: "slot", slot: "state", value: parsed.state, displayValueKey: key },
            lastSpokenMessages: messages
          },
          effects: [{ type: "SPEAK", messages }]
        };
      }
      return handleFailureByLadder(baseCtx, "unmatched_scheme_state");
    }

    if (slot === "everReceived" || slot === "bankOrSimChanged" || slot === "yearlyVerified") {
      if (parsed.yesNoUnknown) {
        if (parsed.band === "high") {
          return advanceAfterSlotCommit(baseCtx, applySlotValue(baseCtx.answers, slot, parsed.yesNoUnknown));
        }
        const valueKey: StringKey =
          parsed.yesNoUnknown === "yes"
            ? "yesLabel"
            : parsed.yesNoUnknown === "no"
              ? "noLabel"
              : "unknownLabel";
        const messages: SpeechMessage[] = [{ key: "confirmItem", params: { value: `@key:${valueKey}` } }];
        return {
          context: {
            ...baseCtx,
            pendingConfirmation: { kind: "slot", slot, value: parsed.yesNoUnknown, displayValueKey: valueKey },
            lastSpokenMessages: messages
          },
          effects: [{ type: "SPEAK", messages }]
        };
      }
      return handleFailureByLadder(baseCtx, "accent");
    }

    if (slot === "lastReceived") {
      if (parsed.yesNoUnknown === "unknown") {
        if (parsed.band === "high") {
          return advanceAfterSlotCommit(baseCtx, applySlotValue(baseCtx.answers, "lastReceived", "unknown"));
        }
        const messages: SpeechMessage[] = [{ key: "confirmItem", params: { value: "@key:unknownLabel" } }];
        return {
          context: {
            ...baseCtx,
            pendingConfirmation: {
              kind: "slot",
              slot: "lastReceived",
              value: "unknown",
              displayValueKey: "unknownLabel"
            },
            lastSpokenMessages: messages
          },
          effects: [{ type: "SPEAK", messages }]
        };
      }
      if (parsed.lastReceived) {
        if (parsed.band === "high" && !parsed.needsYearConfirm) {
          return advanceAfterSlotCommit(baseCtx, applySlotValue(baseCtx.answers, "lastReceived", parsed.lastReceived));
        }
        const monthKey = monthToStringKey(parsed.lastReceived);
        const yearPart = parsed.lastReceived.slice(0, 4);
        const displayParam = parsed.needsYearConfirm ? `@key:${monthKey} ${yearPart}` : `@key:${monthKey}`;
        const messages: SpeechMessage[] = [{ key: "confirmItem", params: { value: displayParam } }];
        return {
          context: {
            ...baseCtx,
            pendingConfirmation: {
              kind: "slot",
              slot: "lastReceived",
              value: parsed.lastReceived,
              displayValueKey: parsed.needsYearConfirm ? undefined : monthKey,
              displayMonth: parsed.needsYearConfirm ? displayParam : undefined
            },
            lastSpokenMessages: messages
          },
          effects: [{ type: "SPEAK", messages }]
        };
      }
      return handleFailureByLadder(baseCtx, "accent");
    }
  }

  // S3_FIX_SELECT
  if (baseCtx.state === "S3_FIX_SELECT") {
    const item: FixableItem | undefined =
      parsed.fixItem ?? (parsed.scheme ? "scheme" : parsed.state ? "state" : parsed.lastReceived ? "month" : undefined);
    if (!item) {
      return handleFailureByLadder(baseCtx, "accent");
    }
    const targetSlot: QuestionSlot =
      item === "scheme"
        ? "scheme"
        : item === "state"
          ? "state"
          : baseCtx.answers.everReceived === "no"
            ? "everReceived"
            : "lastReceived";
    const messages: SpeechMessage[] = [{ key: slotPromptKey(targetSlot, false) }];
    return {
      context: {
        ...baseCtx,
        state: "S3_FIX_VALUE",
        fixTarget: item,
        currentSlot: targetSlot,
        showOptionsHint: false,
        counters: createInitialCounters(),
        lastSpokenMessages: messages
      },
      effects: [{ type: "SPEAK", messages }]
    };
  }

  // S3_READBACK, S7_OFFER, S8_READBACK, S9_WEEK_LATER
  if (
    baseCtx.state === "S3_READBACK" ||
    baseCtx.state === "S7_OFFER" ||
    baseCtx.state === "S8_READBACK" ||
    baseCtx.state === "S9_WEEK_LATER"
  ) {
    if (parsed.yesNoUnknown === "yes" || parsed.yesNoUnknown === "no") {
      if (parsed.band === "high") {
        return handleYesNoDecision(baseCtx, parsed.yesNoUnknown, deps);
      }
      // Medium confidence yes/no -> confirm once, then force buttons
      const actionMap = {
        S3_READBACK: "S3_READBACK",
        S7_OFFER: "S7_OFFER",
        S8_READBACK: "S8_SEND",
        S9_WEEK_LATER: "S9_WEEK_LATER"
      } as const;
      const valueKey: StringKey = parsed.yesNoUnknown === "yes" ? "yesLabel" : "noLabel";
      const messages: SpeechMessage[] = [{ key: "confirmItem", params: { value: `@key:${valueKey}` } }];
      return {
        context: {
          ...baseCtx,
          pendingConfirmation: { kind: "yesno", action: actionMap[baseCtx.state] },
          lastSpokenMessages: messages
        },
        effects: [{ type: "SPEAK", messages }]
      };
    }
    return handleFailureByLadder(baseCtx, "accent");
  }

  return { context: baseCtx, effects: [] };
}

export function reduceEngine(
  context: EngineContext,
  event: EngineEvent,
  deps: EngineDeps = { now: () => Date.now(), random: () => Math.random() }
): EngineStepResult {
  switch (event.type) {
    case "RESET": {
      return {
        context: {
          ...createInitialContext(),
          selectedProfileId: context.selectedProfileId,
          simulateLookupFailure: context.simulateLookupFailure
        },
        effects: [{ type: "STOP_LISTEN" }, { type: "SHOW_CARD", card: "START" }]
      };
    }

    case "SET_PROFILE":
      return { context: { ...context, selectedProfileId: event.profileId }, effects: [] };

    case "SET_SIMULATE_LOOKUP_FAILURE":
      return { context: { ...context, simulateLookupFailure: event.enabled }, effects: [] };

    case "SET_LANG":
    case "KEYPAD_SELECT_LANG": {
      const nextCtx: EngineContext = {
        ...context,
        lang: event.lang,
        langLocked: true,
        detectedLang: event.lang,
        pendingConfirmation:
          context.pendingConfirmation?.kind === "langTie" ? null : context.pendingConfirmation
      };
      if (context.pendingConfirmation?.kind === "langTie") {
        return enterNextCollectOrReadback(nextCtx);
      }
      if (context.state === "IDLE") {
        return { context: nextCtx, effects: [] };
      }
      const prompt = currentPromptMessages(nextCtx).map((m) => ({ ...m, lang: event.lang }));
      const messages: SpeechMessage[] = [{ key: "langSwitched", lang: event.lang }, ...prompt];
      return {
        context: { ...nextCtx, lastSpokenMessages: messages },
        effects: [{ type: "STOP_LISTEN" }, { type: "SPEAK", messages }]
      };
    }

    case "TOGGLE_KEYPAD": {
      if (event.enabled) {
        return {
          context: { ...context, keypadMode: true, keypadReason: "user" },
          effects: [{ type: "STOP_LISTEN" }]
        };
      }
      const nextCtx: EngineContext = {
        ...context,
        keypadMode: false,
        keypadReason: null,
        forceConfirmButtons: false,
        counters: createInitialCounters()
      };
      if (isListeningState(nextCtx.state)) {
        const mode = nextCtx.state === "S7_RECORD" ? "continuous" : "single";
        return {
          context: nextCtx,
          effects: [
            {
              type: "LISTEN",
              mode,
              maxMs: mode === "continuous" ? GRIEVANCE_RECORD_MAX_MS : undefined
            }
          ]
        };
      }
      return { context: nextCtx, effects: [] };
    }

    case "HELPER":
      return transitionToHelper(context);

    case "REPEAT": {
      const messages =
        context.lastSpokenMessages.length > 0
          ? context.lastSpokenMessages
          : currentPromptMessages(context);
      return {
        context,
        effects: [{ type: "STOP_LISTEN" }, { type: "SPEAK", messages }]
      };
    }

    case "START": {
      const messages: SpeechMessage[] = [{ key: "s0Greeting", lang: "hi-IN" }];
      return {
        context: {
          ...createInitialContext(),
          selectedProfileId: context.selectedProfileId,
          simulateLookupFailure: context.simulateLookupFailure,
          state: "S0_GREETING",
          lang: "hi-IN",
          lastSpokenMessages: messages
        },
        effects: [{ type: "SHOW_CARD", card: "CONVERSATION" }, { type: "SPEAK", messages }]
      };
    }

    case "SPEAK_COMPLETED": {
      if (context.state === "S0_GREETING") {
        const nextCtx: EngineContext = { ...context, state: "S1_PROBLEM" };
        return {
          context: nextCtx,
          effects: nextCtx.keypadMode ? [] : [{ type: "LISTEN", mode: "single" }]
        };
      }
      if (context.state === "S5_CAUSE" && context.causeResult) {
        if (context.causeResult.ruleId === 5) {
          return transitionToHelper(context);
        }
        const messages: SpeechMessage[] = [{ key: actionToStringKey(context.causeResult.ruleId) }];
        return {
          context: { ...context, state: "S6_ACTION", lastSpokenMessages: messages },
          effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "ACTION" }]
        };
      }
      if (context.state === "S6_ACTION") {
        const messages: SpeechMessage[] = [{ key: "offerComplaint" }];
        return {
          context: { ...context, state: "S7_OFFER", lastSpokenMessages: messages },
          effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "ACTION" }]
        };
      }
      if (context.state === "S7_RECORD" && !context.keypadMode) {
        return {
          context,
          effects: [{ type: "LISTEN", mode: "continuous", maxMs: GRIEVANCE_RECORD_MAX_MS }]
        };
      }
      if (isListeningState(context.state) && !context.keypadMode) {
        return {
          context,
          effects: [{ type: "LISTEN", mode: "single" }]
        };
      }
      return { context, effects: [] };
    }

    case "STT_ERROR": {
      if (event.error === "denied" || event.error === "unsupported" || event.error === "network") {
        const msgKey: StringKey = event.error === "network" ? "networkError" : "micUnavailable";
        return switchToKeypad(context, "mic_error", msgKey);
      }
      if (event.error === "aborted") {
        return { context, effects: [] };
      }
      // Silence (6s)
      if (context.state === "S7_RECORD") {
        // Recording silence -> finish recording with empty transcript
        const messages = buildGrievanceMessages(context.answers, context.causeResult?.ruleId ?? 5);
        return {
          context: {
            ...context,
            state: "S8_READBACK",
            grievanceWordsRedacted: "",
            lastSpokenMessages: messages
          },
          effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "GRIEVANCE" }]
        };
      }
      const res = handleSilenceFailure(context.counters);
      if (res.action.type === "TO_KEYPAD") {
        return switchToKeypad({ ...context, counters: res.counters }, res.action.reason, "silence");
      }
      const messages: SpeechMessage[] = [{ key: "silence" }];
      return {
        context: { ...context, counters: res.counters, lastSpokenMessages: messages },
        effects: [{ type: "SPEAK", messages }]
      };
    }

    case "UTTERANCE":
      return handleUtterance(context, event.parsed, deps);

    case "LOOKUP_COMPLETED": {
      if (context.state !== "S4_CHECKING") {
        return { context, effects: [] };
      }
      const causeResult = evaluateCauseRules(context.answers, event.outcome);
      const messages: SpeechMessage[] = causeResult.lookupAvailable
        ? [{ key: causeToStringKey(causeResult.ruleId) }]
        : [{ key: "cannotCheckPayment" }, { key: causeToStringKey(causeResult.ruleId) }];
      return {
        context: {
          ...context,
          state: "S5_CAUSE",
          causeResult,
          lastSpokenMessages: messages
        },
        effects: [
          { type: "SPEAK", messages },
          { type: "SHOW_CARD", card: causeResult.ruleId === 5 ? "CONVERSATION" : "ACTION" }
        ]
      };
    }

    case "RECORDING_COMPLETED": {
      if (context.state !== "S7_RECORD") {
        return { context, effects: [] };
      }
      const messages = buildGrievanceMessages(context.answers, context.causeResult?.ruleId ?? 5);
      return {
        context: {
          ...context,
          state: "S8_READBACK",
          grievanceWordsRedacted: event.redactedTranscript.trim(),
          lastSpokenMessages: messages
        },
        effects: [{ type: "STOP_LISTEN" }, { type: "SPEAK", messages }, { type: "SHOW_CARD", card: "GRIEVANCE" }]
      };
    }

    case "KEYPAD_SKIP_RECORDING": {
      const messages = buildGrievanceMessages(context.answers, context.causeResult?.ruleId ?? 5);
      return {
        context: {
          ...context,
          state: "S8_READBACK",
          grievanceWordsRedacted: "",
          lastSpokenMessages: messages
        },
        effects: [{ type: "STOP_LISTEN" }, { type: "SPEAK", messages }, { type: "SHOW_CARD", card: "GRIEVANCE" }]
      };
    }

    case "KEYPAD_YES": {
      if (context.pendingConfirmation?.kind === "slot") {
        const updated = applySlotValue(
          context.answers,
          context.pendingConfirmation.slot,
          context.pendingConfirmation.value
        );
        return advanceAfterSlotCommit(context, updated);
      }
      if (context.state === "S2_COLLECT" || context.state === "S3_FIX_VALUE") {
        if (
          context.currentSlot === "everReceived" ||
          context.currentSlot === "bankOrSimChanged" ||
          context.currentSlot === "yearlyVerified"
        ) {
          return advanceAfterSlotCommit(context, applySlotValue(context.answers, context.currentSlot, "yes"));
        }
      }
      return handleYesNoDecision(context, "yes", deps);
    }

    case "KEYPAD_NO": {
      if (context.pendingConfirmation?.kind === "slot") {
        const slot = context.pendingConfirmation.slot;
        const cleared: EngineContext = {
          ...context,
          pendingConfirmation: null,
          forceConfirmButtons: false
        };
        const messages: SpeechMessage[] = [{ key: slotPromptKey(slot, true) }];
        return {
          context: { ...cleared, currentSlot: slot, showOptionsHint: true, lastSpokenMessages: messages },
          effects: [{ type: "SPEAK", messages }]
        };
      }
      if (context.state === "S2_COLLECT" || context.state === "S3_FIX_VALUE") {
        if (
          context.currentSlot === "everReceived" ||
          context.currentSlot === "bankOrSimChanged" ||
          context.currentSlot === "yearlyVerified"
        ) {
          return advanceAfterSlotCommit(context, applySlotValue(context.answers, context.currentSlot, "no"));
        }
      }
      return handleYesNoDecision(context, "no", deps);
    }

    case "KEYPAD_UNKNOWN": {
      if (
        (context.state === "S2_COLLECT" || context.state === "S3_FIX_VALUE") &&
        (context.currentSlot === "everReceived" ||
          context.currentSlot === "lastReceived" ||
          context.currentSlot === "bankOrSimChanged" ||
          context.currentSlot === "yearlyVerified")
      ) {
        return advanceAfterSlotCommit(context, applySlotValue(context.answers, context.currentSlot, "unknown"));
      }
      return { context, effects: [] };
    }

    case "KEYPAD_SELECT_SCHEME": {
      const base = context.state === "S0_GREETING" ? { ...context, state: "S1_PROBLEM" as const } : context;
      return advanceAfterSlotCommit(base, { ...base.answers, scheme: event.scheme });
    }

    case "KEYPAD_SELECT_STATE": {
      const base = context.state === "S0_GREETING" ? { ...context, state: "S1_PROBLEM" as const } : context;
      return advanceAfterSlotCommit(base, { ...base.answers, state: event.indianState });
    }

    case "KEYPAD_SELECT_MONTH": {
      const base = context.state === "S0_GREETING" ? { ...context, state: "S1_PROBLEM" as const } : context;
      return advanceAfterSlotCommit(base, { ...base.answers, everReceived: "yes", lastReceived: event.month });
    }

    case "KEYPAD_SELECT_FIX_ITEM": {
      if (context.state !== "S3_FIX_SELECT") {
        return { context, effects: [] };
      }
      const targetSlot: QuestionSlot =
        event.item === "scheme"
          ? "scheme"
          : event.item === "state"
            ? "state"
            : context.answers.everReceived === "no"
              ? "everReceived"
              : "lastReceived";
      const messages: SpeechMessage[] = [{ key: slotPromptKey(targetSlot, false) }];
      return {
        context: {
          ...context,
          state: "S3_FIX_VALUE",
          fixTarget: event.item,
          currentSlot: targetSlot,
          showOptionsHint: false,
          counters: createInitialCounters(),
          lastSpokenMessages: messages
        },
        effects: [{ type: "SPEAK", messages }]
      };
    }

    case "SIMULATE_WEEK_LATER": {
      if (context.state !== "S9_FOLLOWUP") {
        return { context, effects: [] };
      }
      const messages: SpeechMessage[] = [{ key: "askArrived" }];
      return {
        context: {
          ...context,
          state: "S9_WEEK_LATER",
          counters: createInitialCounters(),
          lastSpokenMessages: messages
        },
        effects: [{ type: "SPEAK", messages }, { type: "SHOW_CARD", card: "FOLLOWUP" }]
      };
    }
  }
}
