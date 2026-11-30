import type { StringTable } from "../../strings/types";

interface CaptionBarProps {
  caption: string;
  liveTranscript: string;
  noticeText: string | null;
  strings: StringTable;
}

export function CaptionBar({
  caption,
  liveTranscript,
  noticeText,
  strings
}: CaptionBarProps) {
  return (
    <section className="card caption-card" aria-label={strings.appTitle}>
      <p
        className="caption-text"
        aria-live="polite"
        aria-atomic="true"
        data-testid="haq-caption"
      >
        {caption}
      </p>

      {noticeText && (
        <p className="privacy-notice" role="status" data-testid="status-notice">
          {noticeText}
        </p>
      )}

      {liveTranscript && (
        <p className="transcript-box" aria-live="polite" data-testid="live-transcript">
          {liveTranscript}
        </p>
      )}
    </section>
  );
}
