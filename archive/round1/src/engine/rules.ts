import { DEMO_TODAY_MONTH, DEMO_TODAY_YEAR } from "../config";
import type { CauseResult, LookupOutcome, UserAnswers } from "./types";

/**
 * Computes the next YYYY-MM month after a given YYYY-MM string.
 * Returns null if input is null, "unknown", or invalid.
 */
export function getStopMonth(lastReceived: string | "unknown" | null): string | null {
  if (!lastReceived || lastReceived === "unknown") {
    return null;
  }
  const match = /^(\d{4})-(\d{2})$/.exec(lastReceived);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    return null;
  }
  if (month === 12) {
    return `${year + 1}-01`;
  }
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

export function isOctOrNovMonth(yearMonth: string | null): boolean {
  if (!yearMonth) {
    return false;
  }
  const monthPart = yearMonth.slice(5, 7);
  return monthPart === "10" || monthPart === "11";
}

/**
 * Converts a count of missed months relative to DEMO_TODAY into lastReceived YYYY-MM.
 * E.g. with DEMO_TODAY = 2026-11-30, 2 months missed => 2026-09 (September 2026).
 */
export function subtractMonthsFromDemoToday(monthsAgo: number): string {
  const totalMonths = DEMO_TODAY_YEAR * 12 + (DEMO_TODAY_MONTH - 1) - monthsAgo;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}`;
}

/**
 * Pure cause rule evaluator (first match wins).
 */
export function evaluateCauseRules(answers: UserAnswers, lookup: LookupOutcome): CauseResult {
  const record = lookup.available ? lookup.record : null;
  const recordMatchesConfirmed =
    record !== null &&
    (answers.scheme === null || record.scheme === answers.scheme) &&
    (answers.state === null || record.state === answers.state);

  const effectiveRecord = recordMatchesConfirmed ? record : null;
  const lookupAvailable = lookup.available && effectiveRecord !== null;

  const stopMonth = getStopMonth(answers.lastReceived);
  const stopIsOctOrNov = isOctOrNovMonth(stopMonth);

  if (!lookupAvailable) {
    const baseEvidence = [`lookup_unavailable${lookup.reason ? `:${lookup.reason}` : ""}`];

    if (answers.bankOrSimChanged === "yes") {
      return {
        ruleId: 2,
        evidence: [...baseEvidence, "bankOrSimChanged=yes"],
        lookupAvailable: false
      };
    }

    if (stopIsOctOrNov || answers.yearlyVerified === "no") {
      const ev = [...baseEvidence];
      if (stopIsOctOrNov && stopMonth) {
        ev.push(`stopMonth=${stopMonth}`);
      }
      if (answers.yearlyVerified === "no") {
        ev.push("yearlyVerified=no");
      }
      return {
        ruleId: 3,
        evidence: ev,
        lookupAvailable: false
      };
    }

    return {
      ruleId: 5,
      evidence: [...baseEvidence, "no_user_rule_matched"],
      lookupAvailable: false
    };
  }

  // Rule 1: never received AND record says application pending
  if (answers.everReceived === "no" && effectiveRecord.application === "PENDING") {
    return {
      ruleId: 1,
      evidence: ["everReceived=no", "record.application=PENDING"],
      lookupAvailable: true
    };
  }

  // Rule 2: bank or SIM changed = yes, OR record says paid but user's passbook does not show it
  const paidNotInPassbook = effectiveRecord.payment === "PAID" && answers.passbookMissing;
  if (answers.bankOrSimChanged === "yes" || paidNotInPassbook) {
    const ev: string[] = [];
    if (answers.bankOrSimChanged === "yes") {
      ev.push("bankOrSimChanged=yes");
    }
    if (paidNotInPassbook) {
      ev.push("record.payment=PAID+passbookMissing=true");
    }
    return {
      ruleId: 2,
      evidence: ev,
      lookupAvailable: true
    };
  }

  // Rule 3: stopMonth is October or November, OR yearly verification = no
  if (stopIsOctOrNov || answers.yearlyVerified === "no") {
    const ev: string[] = [];
    if (stopIsOctOrNov && stopMonth) {
      ev.push(`stopMonth=${stopMonth}`);
    }
    if (answers.yearlyVerified === "no") {
      ev.push("yearlyVerified=no");
    }
    return {
      ruleId: 3,
      evidence: ev,
      lookupAvailable: true
    };
  }

  // Rule 4: record says Aadhaar and bank names differ
  if (effectiveRecord.nameMismatch) {
    return {
      ruleId: 4,
      evidence: ["record.nameMismatch=true"],
      lookupAvailable: true
    };
  }

  // Rule 5: anything else
  return {
    ruleId: 5,
    evidence: ["no_specific_cause_matched"],
    lookupAvailable: true
  };
}
