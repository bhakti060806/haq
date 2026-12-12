"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API, api, type Cluster, FAILURE_LABEL, type Followup, type Metrics, slipValue, type Ticket } from "@/lib/api";
import CaseDrawer from "../components/CaseDrawer";

type Tab = "queue" | "clusters";
type Sub = "action" | "followups" | "resolved";
const POLL_MS = 2000;
const NEW_FOR_MS = 15000;
const FOLLOWUPS: { key: Followup; label: string }[] = [
  { key: "PENDING", label: "Pending" },
  { key: "CALLBACK_SCHEDULED", label: "Callback Scheduled" },
  { key: "RESOLVED", label: "Resolved" },
];
const SUBS: { key: Sub; label: string }[] = [
  { key: "action", label: "Action Needed" },
  { key: "followups", label: "Follow-Ups" },
  { key: "resolved", label: "Resolved" },
];

function bucket(t: Ticket): Sub {
  if (t.day7_followup === "RESOLVED" || t.status === "VERIFIED_RESOLVED" || t.status === "CLOSED_UNRESOLVED") return "resolved";
  return t.day7_followup === "CALLBACK_SCHEDULED" ? "followups" : "action";
}

export default function OperatorConsole() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [tab, setTab] = useState<Tab>("queue");
  const [sub, setSub] = useState<Sub>("action");
  const [drawer, setDrawer] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Record<string, number>>({}); // case_id -> first seen (ms)
  const seen = useRef<Set<string> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [m, t, c] = await Promise.all([api.metrics(), api.tickets(), api.clusters()]);
      setMetrics(m);
      setTickets(t);
      setClusters(c);
      setLive(true);
      setError(null);
      const now = Date.now();
      if (seen.current === null) {
        seen.current = new Set(t.map((x) => x.case_id)); // first load: nothing is "new"
      } else {
        const arrived = t.filter((x) => !seen.current!.has(x.case_id)).map((x) => x.case_id);
        arrived.forEach((id) => seen.current!.add(id));
        if (arrived.length) setFresh((prev) => ({ ...prev, ...Object.fromEntries(arrived.map((id) => [id, now])) }));
      }
      setFresh((prev) => Object.fromEntries(Object.entries(prev).filter(([, at]) => now - at < NEW_FOR_MS)));
    } catch {
      setLive(false);
      setError(`Cannot reach Haq API at ${API}. Is the backend running?`);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const id = setInterval(refresh, POLL_MS);
    return () => clearInterval(id);
  }, [refresh]);

  const counts = useMemo(() => {
    const c: Record<Sub, number> = { action: 0, followups: 0, resolved: 0 };
    tickets.forEach((t) => c[bucket(t)]++);
    return c;
  }, [tickets]);
  const rows = useMemo(() => tickets.filter((t) => bucket(t) === sub), [tickets, sub]);
  const closeDrawer = useCallback(() => setDrawer(null), []);

  async function setFollowup(t: Ticket, f: Followup) {
    setTickets((ts) => ts.map((x) => (x.case_id === t.case_id ? { ...x, day7_followup: f } : x))); // optimistic
    try {
      await api.patch(t.case_id, { day7_followup: f });
    } finally {
      void refresh();
    }
  }

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">हक <span>Haq</span> <small>CSC / Maha e-Seva Operator Console</small></div>
        <span className="sandbox-badge" title="All records are simulated. Live portals are never scraped.">
          {metrics?.data_mode ?? "SJSA / PFMS Sandbox Adapter"}
        </span>
        <span className={`live-dot ${live ? "on" : ""}`}><i /> {live ? "Live · every 2 s" : "Reconnecting…"}</span>
        <Link className="nav-link" href="/">← Stage Demo</Link>
      </header>

      {error && <div className="error">{error}</div>}

      <div className="kpis">
        <Kpi label="Total Triaged" value={metrics?.total_triaged} />
        <Kpi label="Action Needed" value={metrics ? counts.action : undefined} hint="Open cases not yet in follow-up" />
        <Kpi label="Verified Resolved" value={metrics?.verified_resolved} hint="Confirmed by Day-7 callback" />
      </div>

      <div className="tabs-bar" role="tablist">
        <button role="tab" aria-selected={tab === "queue"} onClick={() => setTab("queue")}>
          Triage Queue <span className="count">{tickets.length}</span>
        </button>
        <button role="tab" aria-selected={tab === "clusters"} onClick={() => setTab("clusters")}>
          Systemic Clusters <span className={`count ${clusters.length ? "alert" : ""}`}>{clusters.length}</span>
        </button>
      </div>

      {tab === "queue" && (
        <section className="workspace" role="tabpanel" aria-label="Triage queue">
          <div className="subfilters" role="group" aria-label="Queue filter">
            {SUBS.map((s) => (
              <button key={s.key} className="chip" aria-pressed={sub === s.key} onClick={() => setSub(s.key)}>
                {s.label} · {counts[s.key]}
              </button>
            ))}
          </div>

          <div className="qrow qhead" aria-hidden>
            <span>Case</span><span>Name / PPO</span><span>Counter</span><span>Reason / कारण</span><span>Day-7 follow-up</span>
          </div>
          {rows.length === 0 && <div className="empty">Nothing here.</div>}
          {rows.map((t) => (
            <div key={t.case_id} className={`qrow ${fresh[t.case_id] ? "fresh" : ""}`} role="button" tabIndex={0}
                 onClick={() => setDrawer(t.case_id)} onKeyDown={(e) => e.key === "Enter" && setDrawer(t.case_id)}>
              <span className="q-case">
                <b className="mono">{t.case_id}</b>
                {fresh[t.case_id] && <span className="new-badge">NEW</span>}
                <small>
                  <span className="rule" title={t.rule_id}>{t.rule_id.slice(0, 7)}</span>
                  {t.confidence === "LOW" && <span className="pill LOW">LOW</span>}
                  {t.privacy_mode === "SMS_ONLY" && <span title="Privacy masked (shared phone)">🔒</span>}
                </small>
              </span>
              <span className="q-name">
                <b>{t.beneficiary_name ?? "Unregistered caller"}</b>
                <small className="mono">{t.ppo_ref ? `PPO ${t.ppo_ref}` : t.phone_masked ?? "no caller id"}</small>
              </span>
              <span><span className={`pill ${t.destination}`}>{t.destination}</span></span>
              <span className="q-reason">{slipValue(t, 2) ?? FAILURE_LABEL[t.failure_mode]}</span>
              <span className="followup" role="radiogroup" aria-label={`Day-7 follow-up for ${t.case_id}`}
                    onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                {FOLLOWUPS.map((f) => (
                  <button key={f.key} role="radio" aria-checked={t.day7_followup === f.key}
                          className={`step ${f.key}`} onClick={() => setFollowup(t, f.key)}>
                    {f.label}
                  </button>
                ))}
              </span>
            </div>
          ))}
        </section>
      )}

      {tab === "clusters" && (
        <section className="workspace" role="tabpanel" aria-label="Systemic clusters">
          {clusters.length === 0 && <div className="empty">No systemic clusters right now.</div>}
          {clusters.map((c) => (
            <div className="cluster" key={`${c.kind}-${c.key}`}>
              <div className="count">{c.open_cases}</div>
              <div>
                <strong>{c.kind === "TALUKA" ? `${c.key} taluka` : c.key.replace("|", " · ")}</strong>
                <p>
                  {c.failure_modes.map((m) => FAILURE_LABEL[m] ?? m).join(", ")}: likely one upstream fault. Raise one bulk
                  request with the branch / Lead District Manager instead of {c.open_cases} separate visits.
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {drawer && <CaseDrawer caseId={drawer} onClose={closeDrawer} onChanged={refresh} />}
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: number | undefined; hint?: string }) {
  return (
    <div className="kpi" title={hint}>
      <span>{label}</span>
      <b>{value ?? "—"}</b>
    </div>
  );
}
