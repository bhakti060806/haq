import { useState } from "react";
import { SEED_PROFILES } from "../../data/profiles";
import type { EngineContext, Lang } from "../../engine/types";

interface DemoPanelProps {
  context: EngineContext;
  demoLang: Lang;
  muted: boolean;
  isPlayingScript: boolean;
  onChangeDemoLang: (lang: Lang) => void;
  onInjectSpeech: (transcript: string, confidence: number | null) => void;
  onInjectSilence: () => void;
  onInjectMicDenied: () => void;
  onPlayWholeScript: () => void;
  onSelectProfile: (profileId: string | null) => void;
  onToggleLookupFailure: (enabled: boolean) => void;
  onToggleMute: (muted: boolean) => void;
  onClearDemoData: () => void;
  onReset: () => void;
}

const SCRIPTED_ANSWERS: Record<
  Lang,
  {
    s1: string;
    scheme: string;
    state: string;
    ever: string;
    last: string;
    bank: string;
    verify: string;
    yes: string;
    no: string;
    grievance: string;
    helper: string;
    fixItem: string;
  }
> = {
  "en-IN": {
    s1: "My widow pension in Maharashtra stopped two months ago",
    scheme: "widow pension",
    state: "Maharashtra",
    ever: "yes",
    last: "September",
    bank: "no",
    verify: "don't know",
    yes: "yes",
    no: "no",
    grievance: "My pension stopped after September and I need help.",
    helper: "helper",
    fixItem: "scheme"
  },
  "hi-IN": {
    s1: "मेरी विधवा pension महाराष्ट्र में दो महीने से नहीं आई है",
    scheme: "विधवा pension",
    state: "महाराष्ट्र",
    ever: "हाँ",
    last: "सितंबर",
    bank: "नहीं",
    verify: "पता नहीं",
    yes: "हाँ",
    no: "नहीं",
    grievance: "सितंबर के बाद पैसा नहीं आया है।",
    helper: "इंसान",
    fixItem: "pension"
  },
  "mr-IN": {
    s1: "माझी विधवा pension महाराष्ट्र मध्ये दोन महिने झाले आली नाही",
    scheme: "विधवा pension",
    state: "महाराष्ट्र",
    ever: "होय",
    last: "सप्टेंबर",
    bank: "नाही",
    verify: "माहित नाही",
    yes: "होय",
    no: "नाही",
    grievance: "सप्टेंबर नंतर माझे पैसे आले नाहीत.",
    helper: "मदतनीस",
    fixItem: "pension"
  }
};

export function getSuggestedDemoReply(context: EngineContext, lang: Lang): string {
  const s = SCRIPTED_ANSWERS[lang];
  if (context.pendingConfirmation?.kind === "langTie") {
    return lang === "mr-IN" ? "मराठी" : "हिंदी";
  }
  if (context.pendingConfirmation) {
    return s.yes;
  }
  switch (context.state) {
    case "S0_GREETING":
    case "S1_PROBLEM":
      return s.s1;
    case "S2_COLLECT":
    case "S3_FIX_VALUE":
      switch (context.currentSlot) {
        case "scheme":
          return s.scheme;
        case "state":
          return s.state;
        case "everReceived":
          return s.ever;
        case "lastReceived":
          return s.last;
        case "bankOrSimChanged":
          return s.bank;
        case "yearlyVerified":
          return s.verify;
        default:
          return s.yes;
      }
    case "S3_FIX_SELECT":
      return s.fixItem;
    case "S7_RECORD":
      return s.grievance;
    default:
      return s.yes;
  }
}

export function DemoPanel({
  context,
  demoLang,
  muted,
  isPlayingScript,
  onChangeDemoLang,
  onInjectSpeech,
  onInjectSilence,
  onInjectMicDenied,
  onPlayWholeScript,
  onSelectProfile,
  onToggleLookupFailure,
  onToggleMute,
  onClearDemoData,
  onReset
}: DemoPanelProps) {
  const [customTranscript, setCustomTranscript] = useState("");
  const [customConfidence, setCustomConfidence] = useState("0.92");
  const scripts = SCRIPTED_ANSWERS[demoLang];
  const suggested = getSuggestedDemoReply(context, demoLang);

  return (
    <section className="dev-panel" aria-label="Demo mode panel" data-testid="demo-panel">
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "8px" }}>
        <strong>Demo Mode (Mock Speech Injector)</strong>
        <div className="dev-panel-grid">
          {(["hi-IN", "mr-IN", "en-IN"] as Lang[]).map((l) => (
            <button
              key={l}
              type="button"
              className="dev-btn"
              style={demoLang === l ? { background: "#0b4f4a", color: "#fff" } : undefined}
              onClick={() => onChangeDemoLang(l)}
              data-testid={`demo-lang-${l}`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="dev-panel-grid">
        <button
          type="button"
          className="dev-btn"
          style={{ background: "#0b4f4a", color: "#fff" }}
          onClick={onPlayWholeScript}
          disabled={isPlayingScript}
          data-testid="demo-play-script"
        >
          {isPlayingScript ? "Playing P1 script..." : "Play whole script (P1)"}
        </button>

        <button
          type="button"
          className="dev-btn"
          onClick={() => onInjectSpeech(suggested, 0.92)}
          data-testid="demo-send-next"
        >
          Send next: &ldquo;{suggested}&rdquo;
        </button>

        <button type="button" className="dev-btn" onClick={() => onInjectSpeech(scripts.yes, 0.92)}>
          Yes ({scripts.yes})
        </button>
        <button type="button" className="dev-btn" onClick={() => onInjectSpeech(scripts.no, 0.92)}>
          No ({scripts.no})
        </button>
      </div>

      <div className="dev-panel-grid">
        <button
          type="button"
          className="dev-btn"
          onClick={onInjectSilence}
          data-testid="demo-silence"
        >
          Silence (6s)
        </button>
        <button
          type="button"
          className="dev-btn"
          onClick={() => onInjectSpeech("mmm background", 0.2)}
          data-testid="demo-noise"
        >
          Noise (0.2)
        </button>
        <button
          type="button"
          className="dev-btn"
          onClick={() => onInjectSpeech(suggested, 0.55)}
          data-testid="demo-med-conf"
        >
          Medium conf (0.55)
        </button>
        <button
          type="button"
          className="dev-btn"
          onClick={() => onInjectSpeech("pension आला नाही, bank में problem है", 0.9)}
          data-testid="demo-mixed-lang"
        >
          Mixed-language sentence
        </button>
        <button
          type="button"
          className="dev-btn"
          onClick={() => onInjectSpeech("ration card", 0.9)}
          data-testid="demo-misheard-scheme"
        >
          Misheard scheme
        </button>
        <button
          type="button"
          className="dev-btn"
          onClick={() => onInjectSpeech(scripts.helper, 0.95)}
          data-testid="demo-helper"
        >
          &ldquo;Helper&rdquo;
        </button>
        <button
          type="button"
          className="dev-btn"
          onClick={onInjectMicDenied}
          data-testid="demo-mic-denied"
        >
          Mic denied
        </button>
      </div>

      <div className="dev-panel-grid" style={{ alignItems: "center" }}>
        <label>
          Profile:{" "}
          <select
            value={context.selectedProfileId ?? ""}
            onChange={(e) => onSelectProfile(e.target.value || null)}
            data-testid="profile-picker"
          >
            <option value="">Auto-match by scheme & state</option>
            {SEED_PROFILES.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label className="toggle-row" style={{ fontSize: "15px" }}>
          <input
            type="checkbox"
            checked={context.simulateLookupFailure}
            onChange={(e) => onToggleLookupFailure(e.target.checked)}
            data-testid="demo-lookup-failure"
          />
          Lookup failure
        </label>

        <label className="toggle-row" style={{ fontSize: "15px" }}>
          <input
            type="checkbox"
            checked={muted}
            onChange={(e) => onToggleMute(e.target.checked)}
            data-testid="demo-mute"
          />
          Mute audio
        </label>

        <button
          type="button"
          className="dev-btn"
          onClick={onClearDemoData}
          data-testid="demo-clear-storage"
        >
          Clear demo data
        </button>

        <button type="button" className="dev-btn" onClick={onReset} data-testid="demo-reset">
          Reset session
        </button>
      </div>

      <div className="dev-panel-grid" style={{ alignItems: "center" }}>
        <input
          type="text"
          value={customTranscript}
          onChange={(e) => setCustomTranscript(e.target.value)}
          placeholder="Custom simulated transcript..."
          style={{ flex: 1, minHeight: "40px", fontSize: "15px", padding: "4px 8px" }}
          data-testid="demo-custom-input"
        />
        <input
          type="number"
          step="0.05"
          min="0"
          max="1"
          value={customConfidence}
          onChange={(e) => setCustomConfidence(e.target.value)}
          style={{ width: "70px", minHeight: "40px", fontSize: "15px", padding: "4px 8px" }}
          aria-label="Simulated confidence"
          data-testid="demo-custom-confidence"
        />
        <button
          type="button"
          className="dev-btn"
          onClick={() => {
            const conf = Number(customConfidence);
            onInjectSpeech(customTranscript, Number.isNaN(conf) ? null : conf);
          }}
          data-testid="demo-custom-send"
        >
          Inject speech
        </button>
      </div>
    </section>
  );
}
