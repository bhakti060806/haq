import type { EngineContext } from "../../engine/types";
import type { VoiceInfo } from "../../speech/types";

interface DebugPanelProps {
  context: EngineContext;
  voiceInfo: VoiceInfo;
}

export function DebugPanel({ context, voiceInfo }: DebugPanelProps) {
  return (
    <section className="dev-panel" aria-label="Debug panel" data-testid="debug-panel">
      <strong>Debug Panel</strong>
      <pre data-testid="debug-json">
        {JSON.stringify(
          {
            state: context.state,
            lang: context.lang,
            detectedLang: context.detectedLang,
            langLocked: context.langLocked,
            lastConfidence: context.lastConfidence,
            keypadMode: context.keypadMode,
            keypadReason: context.keypadReason,
            currentSlot: context.currentSlot,
            counters: context.counters,
            correctionCount: context.correctionCount,
            answers: context.answers,
            causeResult: context.causeResult,
            voiceInUse: voiceInfo
          },
          null,
          2
        )}
      </pre>
    </section>
  );
}
