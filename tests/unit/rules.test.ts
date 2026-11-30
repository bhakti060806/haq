import { describe, expect, it } from "vitest";
import { performMockLookup } from "../../src/data/lookup";
import { SEED_PROFILES } from "../../src/data/profiles";
import { evaluateCauseRules, getStopMonth, subtractMonthsFromDemoToday } from "../../src/engine/rules";
import type { LookupOutcome, UserAnswers } from "../../src/engine/types";

function baseAnswers(overrides: Partial<UserAnswers> = {}): UserAnswers {
  return {
    scheme: "widow",
    state: "maharashtra",
    everReceived: "yes",
    lastReceived: "2026-06",
    bankOrSimChanged: "no",
    yearlyVerified: "yes",
    passbookMissing: false,
    ...overrides
  };
}

describe("month math & cause rules", () => {
  it("computes two months missed relative to DEMO_TODAY (2026-11-30) as 2026-09", () => {
    expect(subtractMonthsFromDemoToday(2)).toBe("2026-09");
    expect(getStopMonth("2026-09")).toBe("2026-10");
    expect(getStopMonth("2026-12")).toBe("2027-01");
    expect(getStopMonth("unknown")).toBeNull();
  });

  it("matches expected rule for all five seed profiles P1-P5", () => {
    for (const p of SEED_PROFILES) {
      const lookup = performMockLookup({
        scheme: p.scheme,
        state: p.state,
        profileId: p.id,
        simulateFailure: false
      });
      expect(lookup.available).toBe(true);
      const result = evaluateCauseRules(
        baseAnswers({
          scheme: p.scheme,
          state: p.state,
          everReceived: p.everReceived,
          lastReceived: p.lastReceived,
          bankOrSimChanged: p.bankOrSimChanged,
          yearlyVerified: p.yearlyVerified
        }),
        lookup
      );
      expect(result.ruleId).toBe(p.expectedRule);
      expect(result.evidence.length).toBeGreaterThan(0);
    }
  });

  it("applies rule precedence: rule 2 wins over rule 3 when bank changed AND stopped in October", () => {
    const lookup: LookupOutcome = {
      available: true,
      record: {
        profileId: "X",
        scheme: "widow",
        state: "maharashtra",
        application: "SANCTIONED",
        payment: "STOPPED",
        nameMismatch: false
      }
    };
    const result = evaluateCauseRules(
      baseAnswers({
        lastReceived: "2026-09", // stopMonth = 2026-10 (Rule 3)
        bankOrSimChanged: "yes" // Rule 2
      }),
      lookup
    );
    expect(result.ruleId).toBe(2);
    expect(result.evidence).toContain("bankOrSimChanged=yes");
  });

  it("triggers rule 2 when record says PAID but user passbook does not show it", () => {
    const lookup: LookupOutcome = {
      available: true,
      record: {
        profileId: "X",
        scheme: "old-age",
        state: "bihar",
        application: "SANCTIONED",
        payment: "PAID",
        nameMismatch: true
      }
    };
    const result = evaluateCauseRules(
      baseAnswers({
        scheme: "old-age",
        state: "bihar",
        lastReceived: "2026-09",
        passbookMissing: true
      }),
      lookup
    );
    expect(result.ruleId).toBe(2);
    expect(result.evidence).toContain("record.payment=PAID+passbookMissing=true");
  });

  it("never triggers a rule on 'unknown' answers", () => {
    const lookup: LookupOutcome = {
      available: true,
      record: {
        profileId: "P5",
        scheme: "widow",
        state: "uttar_pradesh",
        application: "SANCTIONED",
        payment: "STOPPED",
        nameMismatch: false
      }
    };
    const result = evaluateCauseRules(
      baseAnswers({
        scheme: "widow",
        state: "uttar_pradesh",
        everReceived: "unknown",
        lastReceived: "unknown",
        bankOrSimChanged: "unknown",
        yearlyVerified: "unknown"
      }),
      lookup
    );
    expect(result.ruleId).toBe(5);
  });

  it("handles lookup unavailable using only user answers (rules 2, 3, or 5)", () => {
    const failedLookup = performMockLookup({
      scheme: "widow",
      state: "maharashtra",
      profileId: "P1",
      simulateFailure: true
    });
    expect(failedLookup.available).toBe(false);

    const r2 = evaluateCauseRules(baseAnswers({ bankOrSimChanged: "yes" }), failedLookup);
    expect(r2.ruleId).toBe(2);
    expect(r2.lookupAvailable).toBe(false);

    const r3 = evaluateCauseRules(baseAnswers({ lastReceived: "2026-09" }), failedLookup);
    expect(r3.ruleId).toBe(3);

    const r5 = evaluateCauseRules(baseAnswers({ lastReceived: "2026-06" }), failedLookup);
    expect(r5.ruleId).toBe(5);
  });

  it("treats profile-confirmed mismatch as lookup unavailable (never fabricates status)", () => {
    const conflict = performMockLookup({
      scheme: "widow",
      state: "maharashtra",
      profileId: "P2", // P2 is old-age, UP
      simulateFailure: false
    });
    expect(conflict.available).toBe(false);
    expect(conflict.reason).toBe("record_conflict");
  });
});
