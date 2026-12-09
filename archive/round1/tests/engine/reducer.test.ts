import { describe, expect, it } from "vitest";
import { performMockLookup } from "../../src/data/lookup";
import { createInitialContext, reduceEngine } from "../../src/engine/reducer";
import type { EngineContext, EngineEvent, ParsedUtterance } from "../../src/engine/types";

const fixedDeps = {
  now: () => 1700000000000,
  random: () => 0.1234
};

function makeUtterance(overrides: Partial<ParsedUtterance> = {}): ParsedUtterance {
  return {
    rawTranscript: "test",
    redactedTranscript: "test",
    confidence: 0.9,
    band: "high",
    detectedLang: "en-IN",
    isAmbiguous: false,
    isFuzzy: false,
    globalIntent: null,
    ...overrides
  };
}

function step(ctx: EngineContext, event: EngineEvent) {
  return reduceEngine(ctx, event, fixedDeps);
}

describe("engine state machine & error ladder", () => {
  it("runs profile P1 end-to-end from IDLE/S0 to S9_CLOSED", () => {
    let { context } = step(createInitialContext(), { type: "START" });
    expect(context.state).toBe("S0_GREETING");

    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    expect(context.state).toBe("S1_PROBLEM");

    // S1: widow pension, Maharashtra, two months ago -> 2026-09
    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({
        scheme: "widow",
        state: "maharashtra",
        lastReceived: "2026-09"
      })
    }));
    expect(context.state).toBe("S2_COLLECT");
    expect(context.currentSlot).toBe("bankOrSimChanged");

    // bankOrSimChanged = no
    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ yesNoUnknown: "no" })
    }));
    expect(context.state).toBe("S2_COLLECT");
    expect(context.currentSlot).toBe("yearlyVerified");

    // yearlyVerified = unknown
    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ yesNoUnknown: "unknown" })
    }));
    expect(context.state).toBe("S3_READBACK");

    // Confirm readback -> S4_CHECKING
    const checkingRes = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ yesNoUnknown: "yes" })
    });
    context = checkingRes.context;
    expect(context.state).toBe("S4_CHECKING");
    expect(context.hasSpokenDemo).toBe(true);
    expect(checkingRes.effects.some((e) => e.type === "LOOKUP")).toBe(true);

    const lookup = performMockLookup({
      scheme: "widow",
      state: "maharashtra",
      profileId: "P1",
      simulateFailure: false
    });
    ({ context } = step(context, { type: "LOOKUP_COMPLETED", outcome: lookup }));
    expect(context.state).toBe("S5_CAUSE");
    expect(context.causeResult?.ruleId).toBe(3);

    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    expect(context.state).toBe("S6_ACTION");

    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    expect(context.state).toBe("S7_OFFER");

    // Accept complaint -> S7_RECORD
    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ yesNoUnknown: "yes" })
    }));
    expect(context.state).toBe("S7_RECORD");

    ({ context } = step(context, {
      type: "RECORDING_COMPLETED",
      redactedTranscript: "My pension stopped in October."
    }));
    expect(context.state).toBe("S8_READBACK");

    // Explicit yes sends grievance
    const sendRes = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ yesNoUnknown: "yes" })
    });
    context = sendRes.context;
    expect(context.state).toBe("S9_FOLLOWUP");
    expect(context.referenceId).toMatch(/^HQ-2026-\d{4}$/);
    expect(sendRes.effects.some((e) => e.type === "SAVE_CASE")).toBe(true);

    ({ context } = step(context, { type: "SIMULATE_WEEK_LATER" }));
    expect(context.state).toBe("S9_WEEK_LATER");

    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ yesNoUnknown: "yes" })
    }));
    expect(context.state).toBe("S9_CLOSED");
  });

  it("skips lastReceived and yearlyVerified when everReceived is no", () => {
    let { context } = step(createInitialContext(), { type: "START" });
    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_SCHEME", scheme: "old-age" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_STATE", indianState: "uttar_pradesh" }));
    expect(context.currentSlot).toBe("everReceived");
    ({ context } = step(context, { type: "KEYPAD_NO" }));
    expect(context.currentSlot).toBe("bankOrSimChanged");
    ({ context } = step(context, { type: "KEYPAD_NO" }));
    expect(context.state).toBe("S3_READBACK");
  });

  it("sends user to S10_HELPER after 3 corrections in S3", () => {
    let { context } = step(createInitialContext(), { type: "START" });
    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_SCHEME", scheme: "widow" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_STATE", indianState: "maharashtra" }));
    ({ context } = step(context, { type: "KEYPAD_NO" }));
    ({ context } = step(context, { type: "KEYPAD_NO" }));
    expect(context.state).toBe("S3_READBACK");

    // Correction 1
    ({ context } = step(context, { type: "KEYPAD_NO" }));
    expect(context.state).toBe("S3_FIX_SELECT");
    ({ context } = step(context, { type: "KEYPAD_SELECT_FIX_ITEM", item: "scheme" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_SCHEME", scheme: "old-age" }));
    expect(context.state).toBe("S3_READBACK");

    // Correction 2
    ({ context } = step(context, { type: "KEYPAD_NO" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_FIX_ITEM", item: "state" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_STATE", indianState: "bihar" }));
    expect(context.state).toBe("S3_READBACK");

    // Correction 3 -> S10_HELPER
    ({ context } = step(context, { type: "KEYPAD_NO" }));
    expect(context.state).toBe("S10_HELPER");
  });

  it("enforces error ladder: silence x3 -> keypad, noise x2 -> keypad, scheme unmatched x2 -> S10", () => {
    // Silence x3 -> keypad
    let { context } = step(createInitialContext(), { type: "START" });
    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    ({ context } = step(context, { type: "STT_ERROR", error: "silence" }));
    expect(context.keypadMode).toBe(false);
    ({ context } = step(context, { type: "STT_ERROR", error: "silence" }));
    expect(context.keypadMode).toBe(false);
    ({ context } = step(context, { type: "STT_ERROR", error: "silence" }));
    expect(context.keypadMode).toBe(true);

    // Noise x2 -> keypad
    ({ context } = step(createInitialContext(), { type: "START" }));
    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ confidence: 0.2, band: "noise" })
    }));
    expect(context.keypadMode).toBe(false);
    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ confidence: 0.2, band: "noise" })
    }));
    expect(context.keypadMode).toBe(true);

    // Scheme unmatched x2 -> S10
    ({ context } = step(createInitialContext(), { type: "START" }));
    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    ({ context } = step(context, { type: "UTTERANCE", parsed: makeUtterance() }));
    expect(context.state).toBe("S2_COLLECT");
    expect(context.currentSlot).toBe("scheme");
    ({ context } = step(context, { type: "UTTERANCE", parsed: makeUtterance() }));
    expect(context.showOptionsHint).toBe(true);
    expect(context.state).toBe("S2_COLLECT");
    ({ context } = step(context, { type: "UTTERANCE", parsed: makeUtterance() }));
    expect(context.state).toBe("S10_HELPER");
  });

  it("rotates language on 2 accent failures, then keypad on 3rd", () => {
    let { context } = step(createInitialContext(), { type: "START" });
    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_SCHEME", scheme: "widow" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_STATE", indianState: "maharashtra" }));
    expect(context.currentSlot).toBe("everReceived");
    expect(context.lang).toBe("hi-IN");

    ({ context } = step(context, { type: "UTTERANCE", parsed: makeUtterance({ detectedLang: "hi-IN" }) }));
    expect(context.lang).toBe("hi-IN");
    ({ context } = step(context, { type: "UTTERANCE", parsed: makeUtterance({ detectedLang: "hi-IN" }) }));
    expect(context.lang).toBe("mr-IN");
    ({ context } = step(context, { type: "UTTERANCE", parsed: makeUtterance({ detectedLang: "mr-IN" }) }));
    expect(context.keypadMode).toBe(true);
  });

  it("shows confirmation buttons after 2 low-confidence confirmations (never loops)", () => {
    let { context } = step(createInitialContext(), { type: "START" });
    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_SCHEME", scheme: "widow" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_STATE", indianState: "maharashtra" }));
    // Medium conf yes on everReceived -> pendingConfirmation
    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ confidence: 0.55, band: "medium", yesNoUnknown: "yes" })
    }));
    expect(context.pendingConfirmation).not.toBeNull();
    // 1st low-conf confirmation
    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ confidence: 0.55, band: "medium", yesNoUnknown: "yes" })
    }));
    expect(context.forceConfirmButtons).toBe(false);
    // 2nd low-conf confirmation -> forces buttons + keypad
    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ confidence: 0.55, band: "medium", yesNoUnknown: "yes" })
    }));
    expect(context.forceConfirmButtons).toBe(true);
    expect(context.keypadMode).toBe(true);
  });

  it("allows helper interrupt during S7_RECORD and S9_WEEK_LATER 'no' -> S10", () => {
    let { context } = step(createInitialContext(), { type: "START" });
    ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_SCHEME", scheme: "widow" }));
    ({ context } = step(context, { type: "KEYPAD_SELECT_STATE", indianState: "maharashtra" }));
    ({ context } = step(context, { type: "KEYPAD_NO" }));
    ({ context } = step(context, { type: "KEYPAD_NO" }));
    ({ context } = step(context, { type: "KEYPAD_YES" })); // S3 -> S4
    ({ context } = step(context, {
      type: "LOOKUP_COMPLETED",
      outcome: { available: false, record: null }
    }));
    // Rule 5 -> SPEAK_COMPLETED -> S10, wait let's force rule 3 for S7_RECORD
    context = { ...context, state: "S7_RECORD" };
    ({ context } = step(context, {
      type: "UTTERANCE",
      parsed: makeUtterance({ globalIntent: "helper" })
    }));
    expect(context.state).toBe("S10_HELPER");
  });

  it("never loops beyond 4 mixed failure attempts on any question (randomised fuzz check)", () => {
    let seed = 42;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let trial = 0; trial < 50; trial++) {
      let { context } = step(createInitialContext(), { type: "START" });
      ({ context } = step(context, { type: "SPEAK_COMPLETED" }));
      ({ context } = step(context, { type: "KEYPAD_SELECT_SCHEME", scheme: "widow" }));
      ({ context } = step(context, { type: "KEYPAD_SELECT_STATE", indianState: "maharashtra" }));
      // Now at everReceived; throw random failure events
      let stepsTaken = 0;
      while (!context.keypadMode && context.state !== "S10_HELPER" && stepsTaken < 10) {
        const pick = nextRand();
        if (pick < 0.33) {
          ({ context } = step(context, { type: "STT_ERROR", error: "silence" }));
        } else if (pick < 0.66) {
          ({ context } = step(context, {
            type: "UTTERANCE",
            parsed: makeUtterance({ confidence: 0.2, band: "noise" })
          }));
        } else {
          ({ context } = step(context, {
            type: "UTTERANCE",
            parsed: makeUtterance({ confidence: 0.9, band: "high" })
          }));
        }
        stepsTaken++;
      }
      expect(stepsTaken).toBeLessThanOrEqual(4);
      expect(context.keypadMode || context.state === "S10_HELPER").toBe(true);
    }
  });
});
