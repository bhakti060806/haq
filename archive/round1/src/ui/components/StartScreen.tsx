import type { StoredDemoCase } from "../../data/storage";
import type { StringTable } from "../../strings/types";

interface StartScreenProps {
  strings: StringTable;
  savedCase: StoredDemoCase | null;
  onStart: () => void;
  onClearSaved: () => void;
}

export function StartScreen({
  strings,
  savedCase,
  onStart,
  onClearSaved
}: StartScreenProps) {
  return (
    <section className="card start-card" aria-label={strings.appTitle}>
      <button
        type="button"
        className="btn btn-primary btn-full"
        onClick={onStart}
        data-testid="start-button"
      >
        {strings.startButton}
      </button>

      <p className="privacy-notice">{strings.privacyNotice}</p>

      {savedCase && (
        <div className="grievance-block" data-testid="saved-case-banner">
          <div className="ref-badge">{savedCase.referenceId}</div>
          <p>{savedCase.caseSummary}</p>
          <button
            type="button"
            className="btn btn-secondary btn-full"
            onClick={onClearSaved}
            data-testid="clear-demo-data"
          >
            {strings.clearDemoData}
          </button>
        </div>
      )}
    </section>
  );
}
