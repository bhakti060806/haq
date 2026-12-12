export const API = process.env.NEXT_PUBLIC_HAQ_API ?? "http://localhost:8000";

export type Ticket = {
  case_id: string;
  phone_masked: string | null;
  ppo_ref: string | null;
  beneficiary_name: string | null;
  cause_en: string;
  documents_en: string[];
  privacy_mode: "FULL" | "SMS_ONLY";
  documents_mr: string[];
  sms_slip: string | null;
  day7_followup: Followup;
  resolution_source: "SANDBOX_REGISTRY_MATCH" | "SYMPTOM_TRIAGE_FALLBACK";
  scheme: string | null;
  stalled_months: number | null;
  district: string | null;
  taluka: string | null;
  bank_branch_key: string | null;
  rule_id: string;
  failure_mode: string;
  confidence: "HIGH" | "LOW";
  destination: "BANK" | "CSC";
  status: string;
  day7_due_date: string;
  grievance_receipt_no: string | null;
  created_at: string;
};

export type Followup = "PENDING" | "CALLBACK_SCHEDULED" | "RESOLVED";

export type Slot = "scheme" | "stalled_months" | "bank_name" | "recent_account_change" | "life_cert_months_ago";
export type CallStatus = {
  active: boolean;
  elapsed_seconds: number;
  step: "ppo_verify" | "symptom_triage" | null;
  name_verified: boolean;
  slots_captured: Slot[];
  case_id: string | null;
};
export type TriggerKind = "no_ppo" | "ppo_match" | "ppo" | "dena" | "privacy";

/** Value of slip line i ("Label / लेबल: value"); slips are 6 fixed lines. */
export const slipValue = (t: Ticket, i: number) =>
  t.sms_slip?.split("\n")[i]?.split(": ").slice(1).join(": ") || null;

export type Metrics = {
  data_mode: string;
  total_triaged: number;
  wasted_trips_avoided: number;
  verified_resolved: number;
};

export type Cluster = { kind: "BANK_BRANCH" | "TALUKA"; key: string; open_cases: number; failure_modes: string[] };

export type Detail = Ticket & {
  data_mode: string;
  evidence: string[];
  gr_ref: string | null;
  registry: Record<string, string | null> | null;
  profile: Record<string, unknown> | null;
  transcript: { speaker: "HAQ" | "CALLER"; text: string }[];
  sms: { kind: string; body: string; status: string; sent_at: string }[];
  callbacks: { scheduled_for: string; trigger: string | null; outcome: string }[];
  ground_truth: { verified_root_cause: string; agrees: boolean; notes: string | null }[];
  audit: { ts: string; actor: string; action: string }[];
};

async function j<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json() as Promise<T>;
}

export const api = {
  metrics: () => j<Metrics>("/api/metrics"),
  tickets: () => j<Ticket[]>("/api/tickets"),
  clusters: () => j<Cluster[]>("/api/alerts/clusters"),
  portals: () => j<{ name: string; url: string }[]>("/api/portals"),
  detail: (id: string) => j<Detail>(`/api/tickets/${id}`),
  patch: (id: string, body: { status?: string; grievance_receipt_no?: string; day7_followup?: Followup }) =>
    j<Ticket>(`/api/tickets/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  grievance: (id: string) => j<{ text_mr: string; text_en: string }>(`/api/tickets/${id}/grievance`, { method: "POST" }),
  groundTruth: (id: string, verified_root_cause: string, notes: string) =>
    j<{ agrees: boolean }>(`/api/tickets/${id}/ground-truth`, {
      method: "POST",
      body: JSON.stringify({ verified_root_cause, notes }),
    }),
  callStatus: () => j<CallStatus>("/api/call/status"),
  callActive: (active: boolean) =>
    j<CallStatus>("/api/demo/call-active", { method: "POST", body: JSON.stringify({ active }) }),
  reset: () => j<CallStatus>("/api/demo/reset", { method: "POST" }),
  trigger: (kind: TriggerKind) => j<{ status: string; case_id?: string }>(`/api/demo/trigger/${kind}`, { method: "POST" }),
  day7: (id: string, answer: "yes" | "no" | null) =>
    j<{ outcome: string; ticket: Ticket }>(`/api/tickets/${id}/day7`, { method: "POST", body: JSON.stringify({ answer }) }),
};

export const FAILURE_LABEL: Record<string, string> = {
  NPCI_MAPPER_INACTIVE: "NPCI DBT mapper inactive",
  MERGER_IFSC_OR_DORMANT: "Merged-bank IFSC / dormant",
  LIFE_CERT_LAPSED: "Life certificate lapsed",
  SANCTION_OR_UDID_HOLD: "Sanction / UDID hold",
  OOD_ESCALATE: "Needs human review",
};

export const STATUSES = [
  "NEW", "SMS_SENT", "AT_COUNTER", "GRIEVANCE_FILED", "CSC_PRIORITY_ESCALATED", "VERIFIED_RESOLVED", "CLOSED_UNRESOLVED",
];

export const SCHEME_LABEL: Record<string, string> = { SGNAY: "Sanjay Gandhi Niradhar", SHRAVANBAL: "Shravanbal Seva" };
