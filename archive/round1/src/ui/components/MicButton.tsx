import type { StringTable } from "../../strings/types";

export type MicUiStatus = "idle" | "listening" | "thinking" | "speaking";

interface MicButtonProps {
  status: MicUiStatus;
  strings: StringTable;
  disabled?: boolean;
  onPress: () => void;
}

function MicIcon({ status }: { status: MicUiStatus }) {
  if (status === "listening") {
    return (
      <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        <circle cx="12" cy="12" r="9" />
      </svg>
    );
  }
  if (status === "thinking") {
    return (
      <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        <circle cx="5" cy="12" r="2.5" />
        <circle cx="12" cy="12" r="2.5" />
        <circle cx="19" cy="12" r="2.5" />
      </svg>
    );
  }
  if (status === "speaking") {
    return (
      <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
      </svg>
    );
  }
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5-3c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z" />
    </svg>
  );
}

export function MicButton({ status, strings, disabled, onPress }: MicButtonProps) {
  const label =
    status === "listening"
      ? strings.statusListening
      : status === "thinking"
        ? strings.statusThinking
        : status === "speaking"
          ? strings.statusSpeaking
          : strings.statusIdle;

  return (
    <button
      type="button"
      className={`mic-btn mic-btn--${status}`}
      onClick={onPress}
      disabled={disabled}
      aria-label={label}
      data-status={status}
      data-testid="mic-button"
    >
      <MicIcon status={status} />
      <span>{label}</span>
    </button>
  );
}
