import type { EngineContext, FixableItem, IndianState, Lang, Scheme } from "../../engine/types";
import type { StringTable } from "../../strings/types";

interface KeypadPanelProps {
  context: EngineContext;
  strings: StringTable;
  onYes: () => void;
  onNo: () => void;
  onUnknown: () => void;
  onSelectScheme: (scheme: Scheme) => void;
  onSelectState: (state: IndianState) => void;
  onSelectMonth: (month: string) => void;
  onSelectFixItem: (item: FixableItem) => void;
  onSelectLang: (lang: Lang) => void;
  onSkipRecording: () => void;
  onTryVoice: () => void;
}

const RECENT_MONTHS = [
  { value: "2026-11", key: "month11" },
  { value: "2026-10", key: "month10" },
  { value: "2026-09", key: "month09" },
  { value: "2026-08", key: "month08" },
  { value: "2026-07", key: "month07" },
  { value: "2026-06", key: "month06" },
  { value: "2026-05", key: "month05" },
  { value: "2025-12", key: "month12" }
] as const;

export function KeypadPanel({
  context,
  strings,
  onYes,
  onNo,
  onUnknown,
  onSelectScheme,
  onSelectState,
  onSelectMonth,
  onSelectFixItem,
  onSelectLang,
  onSkipRecording,
  onTryVoice
}: KeypadPanelProps) {
  const showSchemeChoices =
    context.state === "S1_PROBLEM" ||
    ((context.state === "S2_COLLECT" || context.state === "S3_FIX_VALUE") &&
      context.currentSlot === "scheme");

  const showStateChoices =
    (context.state === "S2_COLLECT" || context.state === "S3_FIX_VALUE") &&
    context.currentSlot === "state";

  const showMonthChoices =
    (context.state === "S2_COLLECT" || context.state === "S3_FIX_VALUE") &&
    context.currentSlot === "lastReceived";

  const showYesNoUnknown =
    (context.state === "S2_COLLECT" || context.state === "S3_FIX_VALUE") &&
    (context.currentSlot === "everReceived" ||
      context.currentSlot === "bankOrSimChanged" ||
      context.currentSlot === "yearlyVerified");

  const showYesNoOnly =
    context.pendingConfirmation !== null ||
    context.forceConfirmButtons ||
    context.state === "S3_READBACK" ||
    context.state === "S7_OFFER" ||
    context.state === "S8_READBACK" ||
    context.state === "S9_WEEK_LATER";

  return (
    <section className="card keypad-panel" aria-label={strings.keypadActive} data-testid="keypad-panel">
      {context.pendingConfirmation?.kind === "langTie" && (
        <div className="keypad-grid">
          <button type="button" className="btn btn-primary" onClick={() => onSelectLang("hi-IN")}>
            हिंदी
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onSelectLang("mr-IN")}>
            मराठी
          </button>
        </div>
      )}

      {showSchemeChoices && !context.pendingConfirmation && (
        <div className="keypad-grid">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSelectScheme("old-age")}
            data-testid="tile-scheme-old-age"
          >
            {strings.schemeOldAge}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSelectScheme("widow")}
            data-testid="tile-scheme-widow"
          >
            {strings.schemeWidow}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSelectScheme("disability")}
            data-testid="tile-scheme-disability"
          >
            {strings.schemeDisability}
          </button>
        </div>
      )}

      {showStateChoices && !context.pendingConfirmation && (
        <div className="keypad-grid">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSelectState("maharashtra")}
            data-testid="tile-state-maharashtra"
          >
            {strings.stateMaharashtra}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSelectState("uttar_pradesh")}
            data-testid="tile-state-uttar_pradesh"
          >
            {strings.stateUttarPradesh}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onSelectState("bihar")}
            data-testid="tile-state-bihar"
          >
            {strings.stateBihar}
          </button>
        </div>
      )}

      {showMonthChoices && !context.pendingConfirmation && (
        <div className="keypad-grid">
          {RECENT_MONTHS.map((m) => (
            <button
              key={m.value}
              type="button"
              className="btn btn-secondary"
              onClick={() => onSelectMonth(m.value)}
              data-testid={`tile-month-${m.value}`}
            >
              {strings[m.key]}
            </button>
          ))}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onUnknown}
            data-testid="tile-unknown"
          >
            {strings.unknownLabel}
          </button>
        </div>
      )}

      {context.state === "S3_FIX_SELECT" && (
        <div className="keypad-grid">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onSelectFixItem("scheme")}
            data-testid="tile-fix-scheme"
          >
            {strings.itemScheme}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onSelectFixItem("state")}
            data-testid="tile-fix-state"
          >
            {strings.itemState}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onSelectFixItem("month")}
            data-testid="tile-fix-month"
          >
            {strings.itemMonth}
          </button>
        </div>
      )}

      {(showYesNoOnly || showYesNoUnknown) && context.pendingConfirmation?.kind !== "langTie" && (
        <div className="keypad-grid">
          <button
            type="button"
            className="btn btn-success"
            onClick={onYes}
            data-testid="keypad-yes"
          >
            {strings.yesLabel}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={onNo}
            data-testid="keypad-no"
          >
            {strings.noLabel}
          </button>
          {showYesNoUnknown && !context.pendingConfirmation && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onUnknown}
              data-testid="keypad-unknown"
            >
              {strings.unknownLabel}
            </button>
          )}
        </div>
      )}

      {context.state === "S7_RECORD" && (
        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={onSkipRecording}
          data-testid="send-without-recording"
        >
          {strings.sendWithoutRecording}
        </button>
      )}

      {context.keypadMode && context.keypadReason !== "mic_error" && (
        <button
          type="button"
          className="btn btn-secondary btn-full"
          onClick={onTryVoice}
          data-testid="try-voice-again"
        >
          {strings.tryVoiceAgain}
        </button>
      )}
    </section>
  );
}
