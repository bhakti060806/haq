import { redactTwelveDigits } from "../nlu/redact";

const STORAGE_KEY = "haq_demo_case_v1";

export interface StoredDemoCase {
  referenceId: string;
  caseSummary: string;
  followUpPending: boolean;
}

export function saveDemoCase(data: StoredDemoCase): void {
  try {
    const safe: StoredDemoCase = {
      referenceId: redactTwelveDigits(data.referenceId),
      caseSummary: redactTwelveDigits(data.caseSummary),
      followUpPending: Boolean(data.followUpPending)
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // Ignore storage errors in restricted or private browser modes
  }
}

export function loadDemoCase(): StoredDemoCase | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredDemoCase>;
    if (typeof parsed.referenceId !== "string" || typeof parsed.caseSummary !== "string") {
      return null;
    }
    return {
      referenceId: redactTwelveDigits(parsed.referenceId),
      caseSummary: redactTwelveDigits(parsed.caseSummary),
      followUpPending: Boolean(parsed.followUpPending)
    };
  } catch {
    return null;
  }
}

export function clearDemoCase(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
