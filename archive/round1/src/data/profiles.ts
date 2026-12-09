import type {
  ApplicationStatus,
  CauseRuleId,
  IndianState,
  PaymentStatus,
  Scheme,
  YesNoUnknown
} from "../engine/types";

export interface SeedProfile {
  id: string;
  label: string;
  scheme: Scheme;
  state: IndianState;
  everReceived: YesNoUnknown;
  lastReceived: string | "unknown" | null;
  bankOrSimChanged: YesNoUnknown;
  yearlyVerified: YesNoUnknown;
  application: ApplicationStatus;
  payment: PaymentStatus;
  nameMismatch: boolean;
  expectedRule: CauseRuleId;
}

export const SEED_PROFILES: readonly SeedProfile[] = [
  {
    id: "P1",
    label: "P1 — Widow, Maharashtra (Rule 3: life certificate)",
    scheme: "widow",
    state: "maharashtra",
    everReceived: "yes",
    lastReceived: "2026-09",
    bankOrSimChanged: "no",
    yearlyVerified: "unknown",
    application: "SANCTIONED",
    payment: "STOPPED",
    nameMismatch: false,
    expectedRule: 3
  },
  {
    id: "P2",
    label: "P2 — Old-age, Uttar Pradesh (Rule 1: pending)",
    scheme: "old-age",
    state: "uttar_pradesh",
    everReceived: "no",
    lastReceived: null,
    bankOrSimChanged: "no",
    yearlyVerified: "unknown",
    application: "PENDING",
    payment: "NONE",
    nameMismatch: false,
    expectedRule: 1
  },
  {
    id: "P3",
    label: "P3 — Disability, Bihar (Rule 2: bank/SIM changed)",
    scheme: "disability",
    state: "bihar",
    everReceived: "yes",
    lastReceived: "2026-06",
    bankOrSimChanged: "yes",
    yearlyVerified: "yes",
    application: "SANCTIONED",
    payment: "STOPPED",
    nameMismatch: false,
    expectedRule: 2
  },
  {
    id: "P4",
    label: "P4 — Old-age, Maharashtra (Rule 4: name mismatch)",
    scheme: "old-age",
    state: "maharashtra",
    everReceived: "yes",
    lastReceived: "2026-06",
    bankOrSimChanged: "no",
    yearlyVerified: "yes",
    application: "SANCTIONED",
    payment: "STOPPED",
    nameMismatch: true,
    expectedRule: 4
  },
  {
    id: "P5",
    label: "P5 — Widow, Uttar Pradesh (Rule 5: unsure -> helper)",
    scheme: "widow",
    state: "uttar_pradesh",
    everReceived: "yes",
    lastReceived: "2026-07",
    bankOrSimChanged: "no",
    yearlyVerified: "yes",
    application: "SANCTIONED",
    payment: "STOPPED",
    nameMismatch: false,
    expectedRule: 5
  }
];
