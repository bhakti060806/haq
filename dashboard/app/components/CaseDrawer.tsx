"use client";

import { useCallback, useEffect, useState } from "react";
import { api, type Detail, FAILURE_LABEL, SCHEME_LABEL, STATUSES } from "@/lib/api";

type Props = { caseId: string; onClose: () => void; onChanged: () => void };

export default function CaseDrawer({ caseId, onClose, onChanged }: Props) {
  const [d, setD] = useState<Detail | null>(null);
  const [portals, setPortals] = useState<{ name: string; url: string }[]>([]);
  const [grv, setGrv] = useState<{ text_mr: string; text_en: string } | null>(null);
  const [grvLang, setGrvLang] = useState<"mr" | "en">("mr");
  const [copied, setCopied] = useState(false);
  const [receipt, setReceipt] = useState("");
  const [truth, setTruth] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const load = useCallback(async () => setD(await api.detail(caseId)), [caseId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    void api.portals().then(setPortals);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [load, onClose]);

  async function act(fn: () => Promise<unknown>, msg: string) {
    setBusy(true);
    try {
      await fn();
      await load();
      onChanged();
      setFlash(msg);
      setTimeout(() => setFlash(null), 2500);
    } finally {
      setBusy(false);
    }
  }

  async function copyGrievance() {
    const text = grv ? (grvLang === "mr" ? grv.text_mr : grv.text_en) : "";
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (!d) {
    return (
      <>
        <div className="scrim" onClick={onClose} />
        <aside className="drawer" aria-busy="true"><p className="muted">Loading {caseId}…</p></aside>
      </>
    );
  }

  const slip = d.sms.find((s) => s.kind === "SLIP");
  const pendingDay7 = d.callbacks.some((c) => c.outcome === "PENDING");
  const p = d.profile ?? {};

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label={`Case ${d.case_id}`}>
        <header>
          <h3>{d.case_id}</h3>
          <span className={`badge ${d.destination}`}>{d.destination}</span>
          <span className={`badge ${d.confidence}`}>{d.confidence}</span>
          <span className={`badge status ${d.status}`}>{d.status.replaceAll("_", " ")}</span>
          <button className="close" onClick={onClose} aria-label="Close">✕</button>
        </header>
        <p className="muted small" style={{ margin: "6px 0 0" }}>
          {d.resolution_source === "SANDBOX_REGISTRY_MATCH" ? "Registry Lookup" : "Symptom Triage"} · {d.data_mode}
        </p>
        {flash && <div className="section" style={{ borderColor: "#9fd5b6", background: "#effaf3" }}>{flash}</div>}

        <section className="section">
          <h4>Diagnosis (deterministic rules)</h4>
          <dl className="kv">
            <dt>Likely cause</dt><dd><b>{FAILURE_LABEL[d.failure_mode] ?? d.failure_mode}</b> <span className="mono muted">{d.rule_id}</span></dd>
            <dt>Evidence</dt><dd className="mono">{d.evidence.join(" · ")}</dd>
            {d.gr_ref && (<><dt>GR reference</dt><dd>{d.gr_ref}</dd></>)}
            <dt>Scheme</dt><dd>{d.scheme ? SCHEME_LABEL[d.scheme] ?? d.scheme : "Unknown"}</dd>
            <dt>Caller</dt><dd className="mono">{d.phone_masked ?? "—"}{d.ppo_ref ? ` · PPO ${d.ppo_ref}` : ""}</dd>
            {d.registry && (<>
              <dt>Sandbox record</dt>
              <dd>{d.registry.display_alias} · {d.registry.category} · <span className="mono">{d.registry.sandbox_status_code}</span></dd>
              <dt>Bank</dt>
              <dd>{d.registry.bank_name}, {d.registry.branch_name} · IFSC <span className="mono">{d.registry.ifsc}</span> · a/c ••{d.registry.account_last4}</dd>
              <dt>Last paid</dt><dd>{d.registry.last_paid_month}</dd>
            </>)}
          </dl>
        </section>

        {d.profile && (
          <section className="section">
            <h4>Caller profile (extracted · {String(p.extractor)})</h4>
            <dl className="kv">
              {Object.entries(p)
                .filter(([k, v]) => v !== null && !["extractor", "slot_confidence"].includes(k) && !(Array.isArray(v) && v.length === 0))
                .map(([k, v]) => (
                  <FragmentKV key={k} k={k.replaceAll("_", " ")} v={Array.isArray(v) ? v.join(", ") : String(v)} />
                ))}
            </dl>
          </section>
        )}

        {slip && (
          <section className="section">
            <h4>SMS slip sent · {slip.status}</h4>
            <pre className="slip">{slip.body}</pre>
          </section>
        )}

        <section className="section">
          <h4>Official portals (open for assisted verification)</h4>
          <div className="row">
            {portals.map((x) => (
              <a key={x.url} className="btn" href={x.url} target="_blank" rel="noopener noreferrer">{x.name} ↗</a>
            ))}
          </div>
          <p className="note">Links only. Haq never logs in to, scrapes or automates government portals.</p>
        </section>

        <section className="section">
          <h4>Aaple Sarkar / CPGRAMS grievance draft</h4>
          {!grv ? (
            <button className="btn primary" onClick={async () => setGrv(await api.grievance(d.case_id))}>Generate pre-filled grievance</button>
          ) : (
            <>
              <div className="tabs">
                <button className="chip" aria-pressed={grvLang === "mr"} onClick={() => setGrvLang("mr")}>मराठी</button>
                <button className="chip" aria-pressed={grvLang === "en"} onClick={() => setGrvLang("en")}>English</button>
                <button className="btn primary" style={{ marginLeft: "auto" }} onClick={copyGrievance}>{copied ? "Copied ✓" : "Copy grievance"}</button>
              </div>
              <textarea readOnly value={grvLang === "mr" ? grv.text_mr : grv.text_en} />
            </>
          )}
        </section>

        <section className="section">
          <h4>Status & acknowledgement receipt</h4>
          <div className="row">
            <select value={d.status} disabled={busy} onChange={(e) => act(() => api.patch(d.case_id, { status: e.target.value }), "Status updated")}>
              {STATUSES.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
            </select>
            <input placeholder="Govt. receipt / ack no." value={receipt} maxLength={40} onChange={(e) => setReceipt(e.target.value)} />
            <button className="btn" disabled={busy || !receipt.trim()} onClick={() => act(async () => { await api.patch(d.case_id, { grievance_receipt_no: receipt.trim() }); setReceipt(""); }, "Receipt saved · confirmation SMS sent")}>
              Save & SMS beneficiary
            </button>
          </div>
          {d.grievance_receipt_no && <p className="note">Receipt on file: <span className="mono">{d.grievance_receipt_no}</span></p>}
        </section>

        <section className="section">
          <h4>Day-7 verification callback</h4>
          <p className="small" style={{ marginTop: 0 }}>
            Due <b>{d.day7_due_date}</b>. Haq asks: <i>“तुमची पेन्शन आली का?” (Did your pension arrive?)</i>
          </p>
          <div className="row">
            <button className="btn yes" disabled={busy || !pendingDay7} onClick={() => act(() => api.day7(d.case_id, "yes"), "Day-7: pension arrived → VERIFIED RESOLVED")}>Run Day-7 · “Yes, arrived”</button>
            <button className="btn no" disabled={busy || !pendingDay7} onClick={() => act(() => api.day7(d.case_id, "no"), "Day-7: not arrived → escalated to CSC priority")}>Run Day-7 · “No”</button>
            <button className="btn" disabled={busy || !pendingDay7} onClick={() => act(() => api.day7(d.case_id, null), "Day-7: no answer recorded")}>No answer</button>
          </div>
          {d.callbacks.filter((c) => c.outcome !== "PENDING").map((c, i) => (
            <p key={i} className="note">{c.trigger}: {c.outcome}</p>
          ))}
        </section>

        <section className="section">
          <h4>Verified ground truth (after resolution)</h4>
          <div className="row">
            <select value={truth} onChange={(e) => setTruth(e.target.value)}>
              <option value="">Actual root cause…</option>
              {Object.entries(FAILURE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input placeholder="Notes (no Aadhaar / account numbers)" value={notes} onChange={(e) => setNotes(e.target.value)} style={{ flex: 1 }} />
            <button className="btn" disabled={busy || !truth} onClick={() => act(async () => { await api.groundTruth(d.case_id, truth, notes); setTruth(""); setNotes(""); }, "Ground truth logged")}>Log</button>
          </div>
          {d.ground_truth.map((g, i) => (
            <p key={i} className="note">{FAILURE_LABEL[g.verified_root_cause]} — {g.agrees ? "matches diagnosis ✓" : "differs from diagnosis"}</p>
          ))}
        </section>

        <section className="section">
          <h4>Call transcript (redacted)</h4>
          {d.transcript.length === 0 && <p className="muted small">No transcript (seeded case).</p>}
          {d.transcript.map((t, i) => (
            <p key={i} className={`turn ${t.speaker}`}><b>{t.speaker}</b>{t.text || <span className="muted">(silence)</span>}</p>
          ))}
        </section>

        <section className="section">
          <h4>Audit log</h4>
          {d.audit.map((a, i) => (
            <p key={i} className="small mono" style={{ margin: "2px 0" }}>{a.ts.slice(0, 19).replace("T", " ")} · {a.actor} · {a.action}</p>
          ))}
        </section>
      </aside>
    </>
  );
}

function FragmentKV({ k, v }: { k: string; v: string }) {
  return (<><dt>{k}</dt><dd>{v}</dd></>);
}
