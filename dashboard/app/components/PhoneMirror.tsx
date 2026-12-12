"use client";

import type { Ticket, TriggerKind } from "@/lib/api";
import OrbBloop from "@/src/components/ui/orb-bloop";

type Props = {
  ticket: Ticket | null;
  callActive: boolean;
  elapsed: number; // seconds into the live call
  busy: TriggerKind | null;
  onTrigger: (kind: TriggerKind) => void;
};

const TRIGGERS: { kind: Extract<TriggerKind, "ppo" | "dena">; label: string }[] = [
  { kind: "ppo", label: "PPO 408219" },
  { kind: "dena", label: "Dena Bank" },
];

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function PhoneMirror({ ticket, callActive, elapsed, busy, onTrigger }: Props) {
  const slip = callActive ? null : ticket?.sms_slip ?? null;
  const showSlip = !callActive && ticket !== null;

  return (
    <aside className="mirror" aria-label="Citizen phone">
      <div className="mirror-title"><span>Citizen&apos;s phone</span></div>

      <div className="phone">
        <div className="phone-notch" />
        <div className="phone-status"><span>9:41</span><span>●●●● 4G</span></div>

        {showSlip ? (
          <div className="phone-sms" key={ticket.case_id}>
            <div className="thread-head">
              <div className="avatar">हक</div>
              <b>HAQ-SLIP</b>
            </div>
            <div className="thread" aria-live="polite">
              <div className="sms-in">
                <div className="bubble-sms">{slip ?? "(slip not stored for this older case)"}</div>
                <span className="sms-time">to {ticket.phone_masked ?? "caller"} · delivered</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="phone-call" key={callActive ? "active" : "idle"}>
            <OrbBloop state={callActive ? "speak" : "idle"} size={170} audioMode={callActive ? "simulated" : "off"} />
            <b className="call-name">Sevika Tai</b>
            <span className="call-sub" aria-live="polite">{callActive ? mmss(elapsed) : "Ready · तयार"}</span>
          </div>
        )}
      </div>

      <div className="triggers" role="group" aria-label="Demo triggers">
        <span>Demo</span>
        {TRIGGERS.map((t) => (
          <button key={t.kind} onClick={() => onTrigger(t.kind)} disabled={busy !== null}>
            {busy === t.kind ? "…" : t.label}
          </button>
        ))}
      </div>
    </aside>
  );
}
