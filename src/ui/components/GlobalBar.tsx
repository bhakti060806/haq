import type { Lang } from "../../engine/types";
import type { StringTable } from "../../strings/types";

interface GlobalBarProps {
  lang: Lang;
  strings: StringTable;
  keypadMode: boolean;
  inConversation: boolean;
  onLogoTap: () => void;
  onSelectLang: (lang: Lang) => void;
  onRepeat: () => void;
  onHelper: () => void;
  onToggleKeypad: () => void;
}

const LANG_OPTIONS: Array<{ lang: Lang; label: string }> = [
  { lang: "hi-IN", label: "हिंदी" },
  { lang: "mr-IN", label: "मराठी" },
  { lang: "en-IN", label: "English" }
];

export function TopBrandBar({
  lang,
  strings,
  onLogoTap,
  onSelectLang
}: Pick<GlobalBarProps, "lang" | "strings" | "onLogoTap" | "onSelectLang">) {
  return (
    <header className="top-bar">
      <button
        type="button"
        className="brand-button"
        onClick={onLogoTap}
        data-testid="logo-button"
        aria-label={strings.appTitle}
      >
        {strings.appTitle}
      </button>

      <div className="lang-chip-group" role="group" aria-label="Language">
        {LANG_OPTIONS.map((opt) => (
          <button
            key={opt.lang}
            type="button"
            className="lang-chip"
            aria-pressed={lang === opt.lang}
            onClick={() => onSelectLang(opt.lang)}
            data-testid={`lang-chip-${opt.lang}`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </header>
  );
}

export function AlwaysVisibleControls({
  strings,
  keypadMode,
  inConversation,
  onRepeat,
  onHelper,
  onToggleKeypad
}: Pick<
  GlobalBarProps,
  "strings" | "keypadMode" | "inConversation" | "onRepeat" | "onHelper" | "onToggleKeypad"
>) {
  if (!inConversation) {
    return null;
  }

  return (
    <div className="controls-grid" data-testid="global-controls">
      <button
        type="button"
        className="btn btn-secondary"
        onClick={onRepeat}
        data-testid="repeat-button"
      >
        {strings.repeatButton}
      </button>

      <button
        type="button"
        className="btn btn-danger"
        onClick={onHelper}
        data-testid="helper-button"
      >
        {strings.talkToPerson}
      </button>

      <button
        type="button"
        className="btn btn-secondary"
        aria-pressed={keypadMode}
        onClick={onToggleKeypad}
        data-testid="keypad-toggle-button"
      >
        {keypadMode ? strings.tryVoiceAgain : strings.keypadActive}
      </button>
    </div>
  );
}
