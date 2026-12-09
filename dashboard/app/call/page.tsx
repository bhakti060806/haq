"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { API } from "@/lib/api";

// Minimal Web Speech typings (not in lib.dom for all TS versions).
type SR = {
  lang: string; interimResults: boolean; continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start: () => void; stop: () => void;
};
type SRCtor = new () => SR;

type Line = { who: "HAQ" | "CALLER"; text: string };
const LOCALE = { mr: "mr-IN", hi: "hi-IN" } as const;

export default function StageCall() {
  const [lang, setLang] = useState<"mr" | "hi">("mr");
  const [phone, setPhone] = useState("9000000002");
  const [lines, setLines] = useState<Line[]>([]);
  const [state, setState] = useState("IDLE");
  const [caseId, setCaseId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [typed, setTyped] = useState("");
  const [micOk, setMicOk] = useState(true);
  const ws = useRef<WebSocket | null>(null);
  const rec = useRef<SR | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMicOk(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition));
    return () => ws.current?.close();
  }, []);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [lines]);

  function speak(texts: string[]) {
    if (!("speechSynthesis" in window)) return;
    for (const t of texts) {
      const u = new SpeechSynthesisUtterance(t);
      u.lang = LOCALE[lang];
      u.rate = 0.92; // slower for elderly listeners
      window.speechSynthesis.speak(u);
    }
  }

  function start() {
    ws.current?.close();
    setLines([]); setCaseId(null);
    const url = API.replace(/^http/, "ws") + "/demo/browser-call";
    const sock = new WebSocket(url);
    sock.onopen = () => sock.send(JSON.stringify({ type: "start", lang, phone: phone.trim() || null }));
    sock.onmessage = (e) => {
      const m = JSON.parse(e.data) as { haq_text: string[]; fsm_state: string; case_id?: string };
      setLines((l) => [...l, ...m.haq_text.map((t) => ({ who: "HAQ" as const, text: t }))]);
      setState(m.fsm_state);
      if (m.case_id) setCaseId(m.case_id);
      speak(m.haq_text);
    };
    sock.onclose = () => setState((s) => (s === "DONE" ? s : "DISCONNECTED"));
    ws.current = sock;
  }

  function send(text: string) {
    if (!ws.current || ws.current.readyState !== WebSocket.OPEN || !text.trim()) return;
    window.speechSynthesis?.cancel(); // barge-in
    setLines((l) => [...l, { who: "CALLER", text }]);
    ws.current.send(JSON.stringify({ type: "utterance", text }));
  }

  function listen() {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    window.speechSynthesis?.cancel();
    const r = new Ctor();
    r.lang = LOCALE[lang];
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => send(e.results[0][0].transcript);
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }

  const active = state !== "IDLE" && state !== "DONE" && state !== "DISCONNECTED";

  return (
    <div className="shell call">
      <div className="topbar">
        <div className="brand">हक · Stage call <small>Browser Mic mode</small></div>
        <span className="sandbox-badge">Data Mode: SJSA / PFMS Sandbox Adapter</span>
        <Link className="nav-link" href="/" style={{ marginLeft: "auto" }}>← Operator console</Link>
      </div>

      <div className="section row" style={{ marginTop: 16 }}>
        <label className="small">Language{" "}
          <select value={lang} onChange={(e) => setLang(e.target.value as "mr" | "hi")} disabled={active}>
            <option value="mr">मराठी</option><option value="hi">हिंदी</option>
          </select>
        </label>
        <label className="small">Caller phone{" "}
          <input className="mono" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={active} placeholder="blank = unregistered" />
        </label>
        <button className="btn primary" onClick={start}>{active ? "Restart call" : "📞 Start call"}</button>
        <span className="muted small">State: <span className="mono">{state}</span></span>
      </div>
      {!micOk && <div className="error">This browser has no speech recognition. Type the caller&apos;s answers below (Chrome supports mr-IN / hi-IN).</div>}

      <div style={{ minHeight: 280, marginTop: 12 }}>
        {lines.map((l, i) => <div key={i} className={`bubble ${l.who}`}>{l.text}</div>)}
        <div ref={endRef} />
      </div>

      {caseId && (
        <div className="cluster" style={{ borderLeftColor: "var(--csc)", background: "var(--csc-bg)", borderColor: "#9fd5b6" }}>
          <div className="count" style={{ color: "var(--csc)" }}>✓</div>
          <div><strong>Case {caseId} created · SMS slip sent</strong><p>It is now live on the <Link href="/">operator console</Link>.</p></div>
        </div>
      )}

      <div className="row" style={{ justifyContent: "center", marginTop: 16 }}>
        <button className={`mic ${listening ? "on" : ""}`} onClick={listen} disabled={!active || !micOk || listening} aria-label="Speak">🎙</button>
      </div>
      <form className="row" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); send(typed); setTyped(""); }}>
        <input style={{ flex: 1 }} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or type the caller's answer (backup if the mic fails)" disabled={!active} />
        <button className="btn" disabled={!active || !typed.trim()}>Send</button>
      </form>
      <p className="note">Haq never asks for OTPs, bank PINs or Aadhaar numbers. Any long number spoken is redacted before storage.</p>
    </div>
  );
}
