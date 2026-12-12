"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type CallStatus, type Slot, type Ticket, type TriggerKind } from "@/lib/api";
import PhoneMirror from "./components/PhoneMirror";

type Phase = "ready" | "calling" | "ticket";
const POLL_MS = 2000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

const QUESTIONS: { slot: Slot; label: string }[] = [
  { slot: "scheme", label: "Pension Scheme" },
  { slot: "stalled_months", label: "Months Stalled" },
  { slot: "bank_name", label: "Bank & Branch" },
  { slot: "recent_account_change", label: "Recent Account / KYC Change" },
  { slot: "life_cert_months_ago", label: "Last Life Certificate" },
];

export default function StageDemo() {
  const [phase, setPhaseState] = useState<Phase>("ready");
  const phaseRef = useRef<Phase>("ready"); // read inside the poll loop without restarting it
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [status, setStatus] = useState<CallStatus | null>(null);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState<TriggerKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const seen = useRef<Set<string> | null>(null);
  const holding = useRef(false); // a demo trigger is running: it drives the phase itself

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  const startCall = useCallback((elapsedS = 0) => {
    const t = Date.now();
    setStartedAt(t - elapsedS * 1000);
    setNow(t);
    setTicket(null);
    setPhase("calling");
  }, [setPhase]);

  const poll = useCallback(async () => {
    let st: CallStatus, ts: Ticket[];
    try {
      // Status first: the API clears the call only after the ticket is committed, so a
      // poll that sees "inactive" is guaranteed to see the new ticket in the list after it.
      st = await api.callStatus();
      ts = await api.tickets();
      setLive(true);
    } catch {
      setLive(false);
      return;
    }
    setStatus(st); // the tracker follows the call even while a demo trigger runs
    if (seen.current === null) seen.current = new Set(ts.map((x) => x.case_id)); // history is not "new"
    if (holding.current) return;
    const arrived = ts.filter((x) => !seen.current!.has(x.case_id));
    arrived.forEach((x) => seen.current!.add(x.case_id));
    if (arrived.length) {
      setTicket(arrived[0]); // newest first: the call that just ended
      setPhase("ticket");
    } else if (st.active && phaseRef.current !== "calling") {
      startCall(st.elapsed_seconds); // Sarvam's notify_call_connected (or a first tool call) fired
    } else if (!st.active && phaseRef.current === "calling") {
      setPhase("ready"); // call ended or expired without a ticket
    }
  }, [setPhase, startCall]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void poll();
    const id = setInterval(poll, POLL_MS);
    return () => clearInterval(id);
  }, [poll]);

  useEffect(() => {
    if (phase !== "calling") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [phase]);

  async function toggleCall() {
    const on = phaseRef.current !== "calling";
    setError(null);
    try {
      setStatus(await api.callActive(on));
      if (on) startCall();
      else setPhase("ready");
    } catch {
      setError("Cannot reach the Haq API.");
    }
  }

  async function newDemo() {
    setError(null);
    try {
      setStatus(await api.reset());
      setTicket(null);
      setPhase("ready");
    } catch {
      setError("Cannot reach the Haq API.");
    }
  }

  /** Plays the same tool calls the Sarvam agent makes, paced so each tracker step is visible. */
  async function trigger(kind: TriggerKind) {
    const steps: TriggerKind[] = kind === "ppo" ? ["ppo_match", "ppo"] : ["no_ppo", kind];
    setBusy(kind);
    setError(null);
    holding.current = true;
    try {
      setStatus(await api.callActive(true));
      startCall();
      for (const step of steps) {
        await sleep(1300);
        await api.trigger(step);
        await poll(); // refresh the tracker; phase stays put while holding
      }
      await sleep(900);
      holding.current = false;
      await poll(); // pops the new ticket
    } catch {
      setError("Demo trigger failed — is the Haq API running?");
      setPhase("ready");
    } finally {
      holding.current = false;
      setBusy(null);
    }
  }

  const secs = Math.max(0, Math.floor((now - startedAt) / 1000));

  return (
    <div className="stage">
      <header className="topbar">
        <div className="brand">हक <span>Haq</span> <small>· Live Voice Demo</small></div>
        <span className={`live-dot ${live ? "on" : ""}`}><i /> {live ? "Connected" : "Reconnecting…"}</span>
        <button className={`call-btn ${phase === "calling" ? "end" : ""}`} disabled={busy !== null} onClick={toggleCall}>
          {phase === "calling" ? "■ End Live Call" : "📞 Start Live Call"}
        </button>
        <button className="nav-link" disabled={busy !== null} onClick={newDemo}>↺ New Demo</button>
        <Link className="nav-link" href="/operator">CSC Operator Console →</Link>
      </header>

      <main className="stage-main">
        <section className="stage-left" aria-live="polite">
          {error && <div className="error">{error}</div>}
          <Tracker phase={phase} status={status} ticket={phase === "ticket" ? ticket : null} secs={secs} />
        </section>

        <PhoneMirror ticket={phase === "ticket" ? ticket : null} callActive={phase === "calling"} elapsed={secs}
                     busy={busy} onTrigger={trigger} />
      </main>
    </div>
  );
}

/** Judge-facing, English-only view of where the triage is. */
function Tracker({ phase, status, ticket, secs }: { phase: Phase; status: CallStatus | null; ticket: Ticket | null; secs: number }) {
  const step = phase === "ready" ? null : status?.step ?? null;
  const done = ticket !== null;
  const caseId = ticket?.case_id ?? status?.case_id ?? null;
  const chip = phase === "calling" ? `Call active · ${mmss(secs)}` : done ? "Completed" : "Idle";

  return (
    <div className="stage-card tracker">
      <div className="tracker-head">
        <h2>Live Triage Progress</h2>
        <span className={`state-chip ${phase}`}>{phase === "calling" && <i />}{chip}</span>
      </div>

      {step === null && (
        <div className={`blueprint ${phase === "calling" ? "searching" : ""}`}>
          <div className="path">
            <span className="path-tag">Path A</span>
            <h3>PPO Lookup + Name Verification</h3>
            <p>Caller gives a 6-digit PPO. Haq matches the SJSA / PFMS sandbox record, confirms the beneficiary&apos;s
              name, and maps the registry error to one counter.</p>
          </div>
          <div className="path">
            <span className="path-tag">Path B</span>
            <h3>5-Question Symptom Triage</h3>
            <ol>{QUESTIONS.map((q) => <li key={q.slot}>{q.label}</li>)}</ol>
          </div>
          {phase === "calling" && <p className="muted small">Listening for a PPO number…</p>}
        </div>
      )}

      {step === "ppo_verify" && (
        <ol className="steps">
          <Step state="done" n={1} label="PPO Matched" note="SJSA / PFMS Sandbox Adapter · Registry Lookup" />
          <Step state={status?.name_verified || done ? "done" : "current"} n={2} label="Beneficiary Name Verified"
                note={ticket?.beneficiary_name ?? (status?.name_verified ? "Confirmed by caller" : "Waiting for the caller to confirm…")} />
          <Step state={done ? "done" : status?.name_verified ? "current" : "todo"} n={3}
                label={`Single Counter & SMS Slip Issued${caseId && done ? ` (${caseId})` : ""}`}
                note={done ? "Deterministic rule engine · hedged diagnosis" : "Rule engine runs once the name is confirmed"} />
        </ol>
      )}

      {step === "symptom_triage" && (
        <>
          {status?.name_verified && <p className="muted small">PPO matched, but the registry shows no error, so Haq asks symptoms.</p>}
          <ol className="steps">
            {QUESTIONS.map((q, i) => {
              const got = status?.slots_captured.includes(q.slot) ?? false;
              return (
                <Step key={q.slot} n={i + 1} label={q.label} state={got ? "done" : done ? "skip" : "todo"}
                      note={got ? "Captured" : done ? "Not needed for this diagnosis" : "Asking…"} />
              );
            })}
          </ol>
        </>
      )}

      {ticket && (
        <div className="result" key={ticket.case_id}>
          <div className="result-id">
            <span className="ticket-id huge">{ticket.case_id}</span>
            <span className={`counter ${ticket.destination}`}>{ticket.destination}</span>
            {ticket.privacy_mode === "SMS_ONLY" && <span className="pill masked">Privacy Masked</span>}
          </div>
          <p className="result-cause">{ticket.cause_en}</p>
          <ul className="docs" aria-label="Documents to carry">
            {ticket.documents_en.map((d) => <li key={d}>{d}</li>)}
          </ul>
          <p className="muted small">
            {ticket.rule_id.slice(0, 7)} · {ticket.confidence} confidence · SMS slip sent · Day-7 callback {ticket.day7_due_date}
          </p>
        </div>
      )}
    </div>
  );
}

function Step({ n, label, note, state }: { n: number; label: string; note: string; state: "done" | "current" | "todo" | "skip" }) {
  return (
    <li className={`step-row ${state}`}>
      <span className="step-mark" aria-hidden>{state === "done" ? "✓" : state === "skip" ? "–" : n}</span>
      <div>
        <b>{n}. {label}</b>
        <small>{note}</small>
      </div>
    </li>
  );
}
