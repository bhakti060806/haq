"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { API, api, type Cluster, FAILURE_LABEL, type Metrics, SCHEME_LABEL, type Ticket } from "@/lib/api";
import CaseDrawer from "./components/CaseDrawer";

type Filter = "ALL" | "BANK" | "CSC" | "LOW" | "OPEN";
const OPEN = new Set(["NEW", "SMS_SENT", "AT_COUNTER", "GRIEVANCE_FILED", "CSC_PRIORITY_ESCALATED"]);

export default function Console() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [selected, setSelected] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const freshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [m, t, c] = await Promise.all([api.metrics(), api.tickets(), api.clusters()]);
      setMetrics(m);
      setTickets(t);
      setClusters(c);
      setError(null);
    } catch {
      setError(`Cannot reach Haq API at ${API}. Is the backend running?`);
    }
  }, []);

  useEffect(() => {
    // Initial load; later updates arrive over SSE.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const es = new EventSource(`${API}/api/stream`);
    es.onopen = () => setLive(true);
    es.onerror = () => setLive(false);
    const onTicket = (e: MessageEvent) => {
      const t = JSON.parse(e.data) as Ticket;
      setFresh(new Set([t.case_id]));
      if (freshTimer.current) clearTimeout(freshTimer.current);
      freshTimer.current = setTimeout(() => setFresh(new Set()), 2500);
      void refresh();
    };
    es.addEventListener("ticket.created", onTicket);
    es.addEventListener("ticket.updated", onTicket);
    return () => es.close();
  }, [refresh]);

  const rows = useMemo(
    () =>
      tickets.filter((t) =>
        filter === "ALL" ? true
          : filter === "LOW" ? t.confidence === "LOW"
          : filter === "OPEN" ? OPEN.has(t.status)
          : t.destination === filter,
      ),
    [tickets, filter],
  );

  return (
    <div className="shell">
      <div className="topbar">
        <div className="brand">
          हक · Haq <small>CSC / Maha e-Seva Operator Console</small>
        </div>
        <span className="sandbox-badge" title="All records are simulated. Live portals are never scraped.">
          Data Mode: {metrics?.data_mode ?? "SJSA / PFMS Sandbox Adapter"}
        </span>
        <span className={`live-dot ${live ? "on" : ""}`}>
          <i /> {live ? "Live" : "Reconnecting…"}
        </span>
        <Link className="nav-link" href="/call">🎙 Stage call (Browser Mic)</Link>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="metrics">
        <Metric label="Total triaged" value={metrics?.total_triaged} hint="Calls that produced a case" />
        <Metric label="Wasted trips avoided" value={metrics?.wasted_trips_avoided} hint="HIGH-confidence single-counter slips sent" />
        <Metric label="Verified resolved" value={metrics?.verified_resolved} hint="Confirmed by Day-7 callback" />
      </div>

      {clusters.map((c) => (
        <div className="cluster" key={`${c.kind}-${c.key}`} role="alert">
          <div className="count">{c.open_cases}</div>
          <div>
            <strong>
              Systemic cluster: {c.kind === "TALUKA" ? `${c.key} taluka` : c.key.replace("|", " · ")}
            </strong>
            <p>
              {c.open_cases} open cases share this {c.kind === "TALUKA" ? "block" : "bank branch"} —{" "}
              {c.failure_modes.map((m) => FAILURE_LABEL[m] ?? m).join(", ")}. Likely one upstream fault: raise a
              single bulk request with the branch / Lead District Manager instead of {c.open_cases} separate visits.
            </p>
          </div>
        </div>
      ))}

      <div className="panel">
        <div className="panel-head">
          <h2>Case queue</h2>
          <span className="muted small">{rows.length} shown</span>
          <div className="filters" role="group" aria-label="Filter">
            {(["ALL", "OPEN", "BANK", "CSC", "LOW"] as Filter[]).map((f) => (
              <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === "LOW" ? "Low confidence" : f === "OPEN" ? "Open" : f === "ALL" ? "All" : f}
              </button>
            ))}
          </div>
        </div>
        {rows.length === 0 ? (
          <div className="empty">No cases yet. Place a call or run <span className="mono">python -m haq.db.seed --demo</span>.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Case</th>
                <th>Caller</th>
                <th>Source</th>
                <th>Scheme · stalled</th>
                <th>Likely cause</th>
                <th>Confidence</th>
                <th>Go to</th>
                <th>Status</th>
                <th className="hide-sm">Day-7</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.case_id} className={fresh.has(t.case_id) ? "fresh" : ""} onClick={() => setSelected(t.case_id)}>
                  <td className="case-id">{t.case_id}</td>
                  <td className="mono">{t.phone_masked ?? "—"}</td>
                  <td>
                    <span className="badge src">
                      {t.resolution_source === "SANDBOX_REGISTRY_MATCH" ? "Registry lookup" : "Symptom triage"}
                    </span>
                  </td>
                  <td>
                    {t.scheme ? SCHEME_LABEL[t.scheme] ?? t.scheme : <span className="muted">Unknown</span>}
                    <div className="muted small">
                      {t.stalled_months ? `${t.stalled_months} mo stalled` : ""}{t.taluka ? ` · ${t.taluka}` : ""}
                    </div>
                  </td>
                  <td>{FAILURE_LABEL[t.failure_mode] ?? t.failure_mode}</td>
                  <td><span className={`badge ${t.confidence}`}>{t.confidence}</span></td>
                  <td><span className={`badge ${t.destination}`}>{t.destination}</span></td>
                  <td><span className={`badge status ${t.status}`}>{t.status.replaceAll("_", " ")}</span></td>
                  <td className="hide-sm small">{t.day7_due_date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && <CaseDrawer caseId={selected} onClose={() => setSelected(null)} onChanged={refresh} />}
    </div>
  );
}

function Metric({ label, value, hint }: { label: string; value: number | undefined; hint: string }) {
  return (
    <div className="metric">
      <div className="label">{label}</div>
      <div className="value">{value ?? "—"}</div>
      <div className="hint">{hint}</div>
    </div>
  );
}
