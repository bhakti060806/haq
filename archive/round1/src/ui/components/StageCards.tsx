import { DEMO_HELPER_PHONE } from "../../config";
import { buildGrievance } from "../../data/grievance";
import { actionToStringKey, causeToStringKey } from "../../engine/reducer";
import type { EngineContext } from "../../engine/types";
import { STRINGS_BY_LANG } from "../../strings";
import type { StringTable } from "../../strings/types";

export function CheckingCard({ strings }: { strings: StringTable }) {
  return (
    <section className="card" aria-live="polite" data-testid="checking-card">
      <p className="caption-text">{strings.checking}</p>
      <p className="privacy-notice">{strings.demo}</p>
    </section>
  );
}

export function ActionCard({
  context,
  strings,
  onRepeat
}: {
  context: EngineContext;
  strings: StringTable;
  onRepeat: () => void;
}) {
  const ruleId = context.causeResult?.ruleId;
  if (!ruleId || ruleId === 5) {
    return null;
  }
  const causeText = strings[causeToStringKey(ruleId)];
  const actionText = strings[actionToStringKey(ruleId)];

  return (
    <section className="card action-card" aria-label={actionText} data-testid="action-card">
      {!context.causeResult?.lookupAvailable && (
        <p className="privacy-notice">{strings.cannotCheckPayment}</p>
      )}
      <p className="action-card-cause" data-testid="likely-cause">
        {causeText}
      </p>
      <p className="action-card-next" data-testid="next-action">
        {actionText}
      </p>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={onRepeat}
        data-testid="action-repeat-button"
      >
        {strings.repeatButton}
      </button>
    </section>
  );
}

export function RecordingCard({
  strings,
  secondsLeft,
  liveTranscript,
  onDone
}: {
  strings: StringTable;
  secondsLeft: number;
  liveTranscript: string;
  onDone: () => void;
}) {
  return (
    <section className="card" data-testid="recording-card">
      <div className="recording-timer" aria-live="off" data-testid="recording-countdown">
        {secondsLeft}s
      </div>
      {liveTranscript && <p className="transcript-box">{liveTranscript}</p>}
      <button
        type="button"
        className="btn btn-primary btn-full"
        onClick={onDone}
        data-testid="recording-done-button"
      >
        {strings.recordingDone}
      </button>
    </section>
  );
}

export function GrievanceCard({
  context,
  strings,
  onSendYes,
  onSendNo
}: {
  context: EngineContext;
  strings: StringTable;
  onSendYes: () => void;
  onSendNo: () => void;
}) {
  const built = buildGrievance({
    answers: context.answers,
    ruleId: context.causeResult?.ruleId ?? 5,
    userLang: context.lang,
    inYourWordsRaw: context.grievanceWordsRedacted,
    tables: STRINGS_BY_LANG
  });

  return (
    <section className="card" data-testid="grievance-card">
      {context.lang !== "en-IN" && (
        <div className="grievance-block" data-testid="grievance-user-lang">
          {built.userLangSentences.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}

      <div className="grievance-block" data-testid="grievance-english">
        {built.englishSentences.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>

      {built.inYourWordsRedacted && (
        <div className="grievance-block" data-testid="grievance-in-your-words">
          <strong>{strings.inYourWords}:</strong>
          <p>{built.inYourWordsRedacted}</p>
        </div>
      )}

      <div className="keypad-grid">
        <button
          type="button"
          className="btn btn-success"
          onClick={onSendYes}
          data-testid="grievance-send-yes"
        >
          {strings.yesLabel}
        </button>
        <button
          type="button"
          className="btn btn-danger"
          onClick={onSendNo}
          data-testid="grievance-send-no"
        >
          {strings.noLabel}
        </button>
      </div>
    </section>
  );
}

export function FollowUpCard({
  context,
  strings,
  onSimulateWeekLater,
  onArrivedYes,
  onArrivedNo
}: {
  context: EngineContext;
  strings: StringTable;
  onSimulateWeekLater: () => void;
  onArrivedYes: () => void;
  onArrivedNo: () => void;
}) {
  return (
    <section className="card" data-testid="followup-card">
      {context.referenceId && (
        <div>
          <span className="ref-badge" data-testid="reference-id">
            {context.referenceId}
          </span>
        </div>
      )}

      {context.state === "S9_FOLLOWUP" && (
        <button
          type="button"
          className="btn btn-primary btn-full"
          onClick={onSimulateWeekLater}
          data-testid="simulate-week-later"
        >
          {strings.simulateWeekLater}
        </button>
      )}

      {context.state === "S9_WEEK_LATER" && (
        <div className="keypad-grid">
          <button
            type="button"
            className="btn btn-success"
            onClick={onArrivedYes}
            data-testid="week-later-yes"
          >
            {strings.yesLabel}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={onArrivedNo}
            data-testid="week-later-no"
          >
            {strings.noLabel}
          </button>
        </div>
      )}
    </section>
  );
}

export function HelperCard({
  context,
  strings
}: {
  context: EngineContext;
  strings: StringTable;
}) {
  const schemeText = context.answers.scheme
    ? strings[
        context.answers.scheme === "old-age"
          ? "schemeOldAge"
          : context.answers.scheme === "widow"
            ? "schemeWidow"
            : "schemeDisability"
      ]
    : strings.unknownLabel;
  const stateText = context.answers.state
    ? strings[
        context.answers.state === "maharashtra"
          ? "stateMaharashtra"
          : context.answers.state === "uttar_pradesh"
            ? "stateUttarPradesh"
            : "stateBihar"
      ]
    : strings.unknownLabel;
  const causeText = context.causeResult
    ? strings[causeToStringKey(context.causeResult.ruleId)]
    : strings.cause5;

  return (
    <section className="card" data-testid="helper-card">
      <p className="caption-text">{strings.helperPhoneLabel}</p>
      <div className="helper-phone" data-testid="helper-phone">
        {DEMO_HELPER_PHONE}
      </div>
      <div className="grievance-block" data-testid="helper-case-summary">
        <p>
          {schemeText} — {stateText}
        </p>
        <p>{causeText}</p>
        {context.referenceId && <p>{context.referenceId}</p>}
      </div>
    </section>
  );
}
