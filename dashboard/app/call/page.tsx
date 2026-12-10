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
type Turn = {
  haq_text: string[]; fsm_state: string; case_id?: string; haq_audio?: string | null;
  voice?: "sarvam" | "browser"; caller_text?: string; stt_error?: boolean;
};
const LOCALE = { mr: "mr-IN", hi: "hi-IN" } as const;

export default function StageCall() {
  const [lang, setLang] = useState<"mr" | "hi">("mr");
  const [phone, setPhone] = useState("9000000002");
  const [lines, setLines] = useState<Line[]>([]);
  const [state, setState] = useState("IDLE");
  const [caseId, setCaseId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [typed, setTyped] = useState("");
  const [caps, setCaps] = useState({ webSpeech: true, recorder: true });
  const [serverVoice, setServerVoice] = useState(false); // Sarvam STT/TTS live on the API
  const [notice, setNotice] = useState<string | null>(null);
  const ws = useRef<WebSocket | null>(null);
  const rec = useRef<SR | null>(null);
  const media = useRef<MediaRecorder | null>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCaps({
      webSpeech: Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition),
      recorder: typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia),
    });
    return () => { ws.current?.close(); player.current?.pause(); };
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

  function hush() {
    window.speechSynthesis?.cancel();
    player.current?.pause();
  }

  function play(m: Turn) {
    if (!m.haq_text.length) return;
    if (!m.haq_audio) return speak(m.haq_text);
    player.current?.pause();
    player.current = new Audio(`data:audio/wav;base64,${m.haq_audio}`);
    player.current.play().catch(() => speak(m.haq_text));
  }

  function start() {
    ws.current?.close();
    hush();
    setLines([]); setCaseId(null); setNotice(null);
    const url = API.replace(/^http/, "ws") + "/demo/browser-call";
    const sock = new WebSocket(url);
    sock.onopen = () => sock.send(JSON.stringify({ type: "start", lang, phone: phone.trim() || null }));
    sock.onmessage = (e) => {
      const m = JSON.parse(e.data) as Turn;
      if (m.voice) setServerVoice(m.voice === "sarvam");
      setNotice(m.stt_error ? "Couldn't hear that clearly. Try the mic again or type the answer below." : null);
      setLines((l) => [
        ...l,
        ...(m.caller_text ? [{ who: "CALLER" as const, text: m.caller_text }] : []),
        ...m.haq_text.map((t) => ({ who: "HAQ" as const, text: t })),
      ]);
      setState(m.fsm_state);
      if (m.case_id) setCaseId(m.case_id);
      play(m);
    };
    sock.onclose = () => setState((s) => (s === "DONE" ? s : "DISCONNECTED"));
    ws.current = sock;
  }

  function send(text: string) {
    if (!ws.current || ws.current.readyState !== WebSocket.OPEN || !text.trim()) return;
    hush(); // barge-in
    setLines((l) => [...l, { who: "CALLER", text }]);
    ws.current.send(JSON.stringify({ type: "utterance", text }));
  }

  function listen() {
    const w = window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    hush();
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

  // Sarvam mode: record real mic audio, send it to the API for STT. Click again to stop.
  async function record() {
    if (media.current?.state === "recording") return media.current.stop();
    hush();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setNotice("Microphone blocked. Type the caller's answer below.");
      return;
    }
    const r = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      setListening(false);
      const fr = new FileReader();
      fr.onload = () => {
        const data = String(fr.result).split(",")[1] ?? "";
        if (data && ws.current?.readyState === WebSocket.OPEN)
          ws.current.send(JSON.stringify({ type: "audio", mime: r.mimeType, data }));
      };
      fr.readAsDataURL(new Blob(chunks, { type: r.mimeType }));
    };
    media.current = r;
    setListening(true);
    r.start();
    setTimeout(() => r.state === "recording" && r.stop(), 15000); // one answer, never an open mic
  }

  const micOk = serverVoice ? caps.recorder : caps.webSpeech;
  const active = state !== "IDLE" && state !== "DONE" && state !== "DISCONNECTED";

  return (
    <div className="shell call">
      <div className="topbar">
        <div className="brand">हक · Stage call <small>{serverVoice ? "Sarvam voice mode" : "Browser Mic mode"}</small></div>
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
      {!micOk && <div className="error">{serverVoice
        ? "This browser cannot record audio. Type the caller's answers below."
        : "This browser has no speech recognition. Type the caller's answers below (Chrome supports mr-IN / hi-IN)."}</div>}
      {notice && <div className="error">{notice}</div>}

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
        <button className={`mic ${listening ? "on" : ""}`} onClick={serverVoice ? record : listen}
          disabled={!active || !micOk || (listening && !serverVoice)}
          aria-label={listening && serverVoice ? "Stop recording" : "Speak"}>{listening && serverVoice ? "⏹" : "🎙"}</button>
      </div>
      <form className="row" style={{ marginTop: 14 }} onSubmit={(e) => { e.preventDefault(); send(typed); setTyped(""); }}>
        <input style={{ flex: 1 }} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or type the caller's answer (backup if the mic fails)" disabled={!active} />
        <button className="btn" disabled={!active || !typed.trim()}>Send</button>
      </form>
      <p className="note">Haq never asks for OTPs, bank PINs or Aadhaar numbers. Any long number spoken is redacted before storage.</p>
    </div>
  );
}
