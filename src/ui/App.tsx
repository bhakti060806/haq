import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CHECKING_DELAY_MS, GRIEVANCE_RECORD_MAX_MS } from "../config";
import { performMockLookup } from "../data/lookup";
import { clearDemoCase, loadDemoCase, saveDemoCase, type StoredDemoCase } from "../data/storage";
import { createInitialContext, reduceEngine } from "../engine/reducer";
import type { EngineContext, EngineEffect, EngineEvent, Lang } from "../engine/types";
import { parseUtterance } from "../nlu/parse";
import { redactTwelveDigits } from "../nlu/redact";
import { createVolumeBargeInMonitor, isEchoTranscript, type BargeInMonitor } from "../speech/bargeIn";
import { MockStt, MockTts } from "../speech/mockAdapters";
import type { Stt, SttOutcome, Tts, VoiceInfo } from "../speech/types";
import { WebSpeechStt } from "../speech/webSpeechStt";
import { WebSpeechTts } from "../speech/webSpeechTts";
import { getStringTable } from "../strings";
import { formatSpeechMessages } from "../strings/format";
import { CaptionBar } from "./components/CaptionBar";
import { DebugPanel } from "./components/DebugPanel";
import { DemoPanel, getSuggestedDemoReply } from "./components/DemoPanel";
import { AlwaysVisibleControls, TopBrandBar } from "./components/GlobalBar";
import { KeypadPanel } from "./components/KeypadPanel";
import { MicButton, type MicUiStatus } from "./components/MicButton";
import { StartScreen } from "./components/StartScreen";
import {
  ActionCard,
  CheckingCard,
  FollowUpCard,
  GrievanceCard,
  HelperCard,
  RecordingCard
} from "./components/StageCards";

function readQueryFlag(name: string): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get(name) === "1";
}

export interface AppProps {
  sttAdapter?: Stt;
  ttsAdapter?: Tts;
}

export function App({ sttAdapter, ttsAdapter }: AppProps = {}) {
  const initialDemoOpen = readQueryFlag("demo");
  const useMockByQuery = readQueryFlag("mockSpeech");

  const stt = useMemo<Stt>(
    () => sttAdapter ?? (useMockByQuery ? new MockStt(true) : new WebSpeechStt()),
    [sttAdapter, useMockByQuery]
  );
  const tts = useMemo<Tts>(
    () => ttsAdapter ?? (useMockByQuery ? new MockTts(0) : new WebSpeechTts()),
    [ttsAdapter, useMockByQuery]
  );

  const [context, setContext] = useState<EngineContext>(() => createInitialContext());
  const contextRef = useRef<EngineContext>(context);
  contextRef.current = context;

  const [micStatus, setMicStatus] = useState<MicUiStatus>("idle");
  const [liveTranscript, setLiveTranscript] = useState("");
  const [noticeText, setNoticeText] = useState<string | null>(null);
  const [savedCase, setSavedCase] = useState<StoredDemoCase | null>(() => loadDemoCase());

  const [demoOpen, setDemoOpen] = useState<boolean>(initialDemoOpen);
  const [debugOpen, setDebugOpen] = useState<boolean>(false);
  const [demoLang, setDemoLang] = useState<Lang>("hi-IN");
  const [muted, setMuted] = useState<boolean>(useMockByQuery);
  const [autoBargeIn, setAutoBargeIn] = useState<boolean>(false);
  const [isPlayingScript, setIsPlayingScript] = useState<boolean>(false);
  const [recordingSecondsLeft, setRecordingSecondsLeft] = useState<number>(
    Math.round(GRIEVANCE_RECORD_MAX_MS / 1000)
  );

  const speechGenRef = useRef(0);
  const listenGenRef = useRef(0);
  const lookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bargeMonitorRef = useRef<BargeInMonitor | null>(null);
  const lastSpokenTextRef = useRef<string>("");
  const logoTapsRef = useRef<number[]>([]);

  useEffect(() => {
    tts.setMuted?.(muted);
  }, [muted, tts]);

  const strings = getStringTable(context.lang);

  const cancelActiveSpeechAndTimers = useCallback(() => {
    speechGenRef.current += 1;
    tts.cancel();
    bargeMonitorRef.current?.stop();
    bargeMonitorRef.current = null;
    if (lookupTimerRef.current !== null) {
      clearTimeout(lookupTimerRef.current);
      lookupTimerRef.current = null;
    }
  }, [tts]);

  const stopActiveListening = useCallback(() => {
    listenGenRef.current += 1;
    stt.abort();
  }, [stt]);

  const dispatchRef = useRef<(event: EngineEvent) => void>(() => {});

  const handleSttOutcome = useCallback((outcome: SttOutcome, wasDuringSpeech = false) => {
    setMicStatus("thinking");
    if (outcome.kind === "aborted") {
      setMicStatus("idle");
      return;
    }
    if (
      outcome.kind === "silence" ||
      outcome.kind === "denied" ||
      outcome.kind === "unsupported" ||
      outcome.kind === "network"
    ) {
      if (outcome.kind === "denied" || outcome.kind === "unsupported") {
        setNoticeText(getStringTable(contextRef.current.lang).micUnavailable);
      } else if (outcome.kind === "network") {
        setNoticeText(getStringTable(contextRef.current.lang).networkError);
      }
      setMicStatus("idle");
      dispatchRef.current({ type: "STT_ERROR", error: outcome.kind });
      return;
    }
    if (outcome.kind === "noise") {
      const parsed = parseUtterance("", 0.2);
      setMicStatus("idle");
      dispatchRef.current({ type: "UTTERANCE", parsed });
      return;
    }

    const safeTranscript = redactTwelveDigits(outcome.result.transcript);
    if (wasDuringSpeech && isEchoTranscript(safeTranscript, lastSpokenTextRef.current)) {
      setMicStatus("idle");
      return;
    }

    setLiveTranscript(safeTranscript);

    if (contextRef.current.state === "S7_RECORD") {
      const parsedCheck = parseUtterance(safeTranscript, outcome.result.confidence);
      if (parsedCheck.globalIntent === "helper") {
        setMicStatus("idle");
        dispatchRef.current({ type: "HELPER" });
        return;
      }
      setMicStatus("idle");
      dispatchRef.current({ type: "RECORDING_COMPLETED", redactedTranscript: safeTranscript });
      return;
    }

    const parsed = parseUtterance(safeTranscript, outcome.result.confidence);
    setMicStatus("idle");
    dispatchRef.current({ type: "UTTERANCE", parsed });
  }, []);

  const startListening = useCallback(
    (mode: "single" | "continuous", maxMs?: number) => {
      if (contextRef.current.keypadMode && mode === "single") {
        setMicStatus("idle");
        return;
      }
      listenGenRef.current += 1;
      const gen = listenGenRef.current;
      setMicStatus("listening");
      setNoticeText(null);

      void stt
        .listen(contextRef.current.lang, {
          maxMs,
          onInterim: (text) => {
            if (listenGenRef.current === gen) {
              setLiveTranscript(redactTwelveDigits(text));
            }
          }
        })
        .then((outcome) => {
          if (listenGenRef.current !== gen) {
            return;
          }
          handleSttOutcome(outcome);
        });
    },
    [handleSttOutcome, stt]
  );

  const runEffects = useCallback(
    (effects: EngineEffect[], nextCtx: EngineContext) => {
      for (const effect of effects) {
        if (effect.type === "STOP_LISTEN") {
          stopActiveListening();
          setMicStatus((prev) => (prev === "listening" ? "idle" : prev));
        } else if (effect.type === "SAVE_CASE") {
          const item: StoredDemoCase = {
            referenceId: effect.referenceId,
            caseSummary: effect.summary,
            followUpPending: effect.followUpPending
          };
          saveDemoCase(item);
          setSavedCase(item);
        } else if (effect.type === "LOOKUP") {
          if (lookupTimerRef.current !== null) {
            clearTimeout(lookupTimerRef.current);
          }
          lookupTimerRef.current = setTimeout(() => {
            lookupTimerRef.current = null;
            if (contextRef.current.state !== "S4_CHECKING") {
              return;
            }
            const outcome = performMockLookup({
              scheme: effect.scheme,
              state: effect.state,
              profileId: effect.profileId,
              simulateFailure: effect.simulateFailure
            });
            dispatchRef.current({ type: "LOOKUP_COMPLETED", outcome });
          }, CHECKING_DELAY_MS);
        } else if (effect.type === "SPEAK") {
          speechGenRef.current += 1;
          const gen = speechGenRef.current;
          const textToSpeak = formatSpeechMessages(effect.messages, (override) =>
            getStringTable(override ?? nextCtx.lang)
          );
          const speakLang = effect.messages[0]?.lang ?? nextCtx.lang;
          lastSpokenTextRef.current = textToSpeak;
          setMicStatus("speaking");

          if (autoBargeIn && !muted) {
            const monitor = createVolumeBargeInMonitor({
              onBargeIn: () => {
                if (speechGenRef.current !== gen) return;
                cancelActiveSpeechAndTimers();
                startListening("single");
              }
            });
            bargeMonitorRef.current = monitor;
            void monitor.start();
          }

          void tts.speak(textToSpeak, speakLang).then(() => {
            if (speechGenRef.current !== gen) {
              return;
            }
            bargeMonitorRef.current?.stop();
            bargeMonitorRef.current = null;
            setMicStatus("idle");
            dispatchRef.current({ type: "SPEAK_COMPLETED" });
          });
        } else if (effect.type === "LISTEN") {
          startListening(effect.mode, effect.maxMs);
        }
      }
    },
    [autoBargeIn, cancelActiveSpeechAndTimers, muted, startListening, stopActiveListening, tts]
  );

  const dispatch = useCallback(
    (event: EngineEvent) => {
      const result = reduceEngine(contextRef.current, event, {
        now: () => Date.now(),
        random: () => Math.random()
      });
      contextRef.current = result.context;
      setContext(result.context);
      runEffects(result.effects, result.context);
    },
    [runEffects]
  );

  dispatchRef.current = dispatch;

  // User-initiated actions always interrupt speech cleanly first
  const userDispatch = useCallback(
    (event: EngineEvent) => {
      cancelActiveSpeechAndTimers();
      if (event.type !== "RECORDING_COMPLETED") {
        stopActiveListening();
      }
      setNoticeText(null);
      dispatch(event);
    },
    [cancelActiveSpeechAndTimers, dispatch, stopActiveListening]
  );

  // S7_RECORD 30s countdown timer
  useEffect(() => {
    if (context.state !== "S7_RECORD") {
      setRecordingSecondsLeft(Math.round(GRIEVANCE_RECORD_MAX_MS / 1000));
      return;
    }
    setRecordingSecondsLeft(Math.round(GRIEVANCE_RECORD_MAX_MS / 1000));
    const id = setInterval(() => {
      setRecordingSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [context.state]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelActiveSpeechAndTimers();
      stopActiveListening();
    };
  }, [cancelActiveSpeechAndTimers, stopActiveListening]);

  // Demo script player (P1 S0 -> S9)
  useEffect(() => {
    if (!isPlayingScript) return;
    if (context.state === "S9_FOLLOWUP" || context.state === "S10_HELPER" || context.state === "S9_CLOSED") {
      setIsPlayingScript(false);
      return;
    }
    if (context.state === "IDLE") {
      userDispatch({ type: "START" });
      return;
    }
    if (context.state === "S4_CHECKING" || context.state === "S5_CAUSE" || context.state === "S6_ACTION") {
      return;
    }
    if (micStatus === "speaking" && context.state !== "S0_GREETING") {
      return;
    }

    const delay = muted ? 80 : 350;
    const timer = setTimeout(() => {
      if (contextRef.current.state === "S0_GREETING") {
        return;
      }
      const reply = getSuggestedDemoReply(contextRef.current, demoLang);
      if (contextRef.current.state === "S7_RECORD") {
        setLiveTranscript(reply);
        stopActiveListening();
        dispatch({ type: "RECORDING_COMPLETED", redactedTranscript: reply });
      } else {
        cancelActiveSpeechAndTimers();
        stopActiveListening();
        handleSttOutcome({
          kind: "result",
          result: { transcript: reply, confidence: 0.94, isFinal: true }
        });
      }
    }, delay);

    return () => clearTimeout(timer);
  }, [
    cancelActiveSpeechAndTimers,
    context.state,
    context.currentSlot,
    context.pendingConfirmation,
    demoLang,
    dispatch,
    handleSttOutcome,
    isPlayingScript,
    micStatus,
    muted,
    stopActiveListening,
    userDispatch
  ]);

  const handleMicPress = () => {
    if (micStatus === "speaking") {
      // Barge-in (a): tapping mic always stops speech and listens
      cancelActiveSpeechAndTimers();
      if (context.state === "S0_GREETING") {
        dispatch({ type: "SPEAK_COMPLETED" });
      } else {
        startListening(context.state === "S7_RECORD" ? "continuous" : "single",
          context.state === "S7_RECORD" ? GRIEVANCE_RECORD_MAX_MS : undefined
        );
      }
      return;
    }
    if (micStatus === "listening") {
      // Double-tap while listening: if in S7_RECORD, commit; otherwise ignore duplicate tap cleanly
      if (context.state === "S7_RECORD") {
        if (stt.finishNow) {
          stt.finishNow();
        } else {
          stopActiveListening();
          dispatch({ type: "RECORDING_COMPLETED", redactedTranscript: liveTranscript });
        }
      }
      return;
    }
    if (context.keypadMode) {
      userDispatch({ type: "TOGGLE_KEYPAD", enabled: false });
      return;
    }
    startListening(
      context.state === "S7_RECORD" ? "continuous" : "single",
      context.state === "S7_RECORD" ? GRIEVANCE_RECORD_MAX_MS : undefined
    );
  };

  const handleLogoTap = () => {
    const now = Date.now();
    const recent = logoTapsRef.current.filter((t) => now - t < 3000);
    recent.push(now);
    logoTapsRef.current = recent;
    if (recent.length >= 5) {
      logoTapsRef.current = [];
      setDemoOpen((prev) => !prev);
    }
  };

  const handleInjectDemoSpeech = (transcript: string, confidence: number | null) => {
    cancelActiveSpeechAndTimers();
    stopActiveListening();
    if (contextRef.current.state === "IDLE") {
      dispatch({ type: "START" });
      setTimeout(() => {
        handleSttOutcome({
          kind: "result",
          result: { transcript, confidence, isFinal: true }
        });
      }, 20);
      return;
    }
    handleSttOutcome({
      kind: "result",
      result: { transcript, confidence, isFinal: true }
    });
  };

  const captionText = useMemo(() => {
    if (context.state === "IDLE") {
      return strings.startButton;
    }
    if (context.lastSpokenMessages.length === 0) {
      return "";
    }
    return formatSpeechMessages(context.lastSpokenMessages, (override) =>
      getStringTable(override ?? context.lang)
    );
  }, [context.lang, context.lastSpokenMessages, context.state, strings.startButton]);

  const voiceInfo: VoiceInfo = tts.getVoiceInfo
    ? tts.getVoiceInfo(context.lang)
    : {
        requestedLang: context.lang,
        voiceName: "Browser Default",
        voiceLang: context.lang,
        fallbackNote: "none"
      };

  const showKeypadPanel =
    context.state !== "IDLE" &&
    context.state !== "S4_CHECKING" &&
    context.state !== "S5_CAUSE" &&
    context.state !== "S6_ACTION" &&
    context.state !== "S9_FOLLOWUP" &&
    context.state !== "S9_CLOSED" &&
    context.state !== "S10_HELPER" &&
    (context.keypadMode ||
      context.forceConfirmButtons ||
      context.showOptionsHint ||
      context.state === "S3_FIX_SELECT");

  const inConversation = context.state !== "IDLE";

  return (
    <div className="haq-shell" data-state={context.state}>
      <div className="demo-ribbon" data-testid="demo-ribbon">
        {strings.demoBadge}
      </div>

      <main className="haq-container">
        <TopBrandBar
          lang={context.lang}
          strings={strings}
          onLogoTap={handleLogoTap}
          onSelectLang={(lang) => userDispatch({ type: "SET_LANG", lang })}
        />

        {context.state === "IDLE" ? (
          <StartScreen
            strings={strings}
            savedCase={savedCase}
            onStart={() => {
              setLiveTranscript("");
              userDispatch({ type: "START" });
            }}
            onClearSaved={() => {
              clearDemoCase();
              setSavedCase(null);
            }}
          />
        ) : (
          <>
            <CaptionBar
              caption={captionText}
              liveTranscript={liveTranscript}
              noticeText={noticeText}
              strings={strings}
            />

            {context.state === "S4_CHECKING" && <CheckingCard strings={strings} />}

            {(context.state === "S5_CAUSE" ||
              context.state === "S6_ACTION" ||
              context.state === "S7_OFFER") && (
              <ActionCard
                context={context}
                strings={strings}
                onRepeat={() => userDispatch({ type: "REPEAT" })}
              />
            )}

            {context.state === "S7_RECORD" && (
              <RecordingCard
                strings={strings}
                secondsLeft={recordingSecondsLeft}
                liveTranscript={liveTranscript}
                onDone={() => {
                  if (stt.finishNow && micStatus === "listening") {
                    stt.finishNow();
                  } else {
                    stopActiveListening();
                    dispatch({ type: "RECORDING_COMPLETED", redactedTranscript: liveTranscript });
                  }
                }}
              />
            )}

            {context.state === "S8_READBACK" && (
              <GrievanceCard
                context={context}
                strings={strings}
                onSendYes={() => userDispatch({ type: "KEYPAD_YES" })}
                onSendNo={() => userDispatch({ type: "KEYPAD_NO" })}
              />
            )}

            {(context.state === "S9_FOLLOWUP" ||
              context.state === "S9_WEEK_LATER" ||
              context.state === "S9_CLOSED") && (
              <FollowUpCard
                context={context}
                strings={strings}
                onSimulateWeekLater={() => userDispatch({ type: "SIMULATE_WEEK_LATER" })}
                onArrivedYes={() => userDispatch({ type: "KEYPAD_YES" })}
                onArrivedNo={() => userDispatch({ type: "KEYPAD_NO" })}
              />
            )}

            {context.state === "S10_HELPER" && (
              <HelperCard context={context} strings={strings} />
            )}

            {showKeypadPanel && (
              <KeypadPanel
                context={context}
                strings={strings}
                onYes={() => userDispatch({ type: "KEYPAD_YES" })}
                onNo={() => userDispatch({ type: "KEYPAD_NO" })}
                onUnknown={() => userDispatch({ type: "KEYPAD_UNKNOWN" })}
                onSelectScheme={(scheme) => userDispatch({ type: "KEYPAD_SELECT_SCHEME", scheme })}
                onSelectState={(indianState) =>
                  userDispatch({ type: "KEYPAD_SELECT_STATE", indianState })
                }
                onSelectMonth={(month) => userDispatch({ type: "KEYPAD_SELECT_MONTH", month })}
                onSelectFixItem={(item) => userDispatch({ type: "KEYPAD_SELECT_FIX_ITEM", item })}
                onSelectLang={(lang) => userDispatch({ type: "KEYPAD_SELECT_LANG", lang })}
                onSkipRecording={() => userDispatch({ type: "KEYPAD_SKIP_RECORDING" })}
                onTryVoice={() => userDispatch({ type: "TOGGLE_KEYPAD", enabled: false })}
              />
            )}

            {context.state !== "S4_CHECKING" &&
              context.state !== "S9_CLOSED" &&
              context.state !== "S10_HELPER" && (
                <MicButton
                  status={micStatus}
                  strings={strings}
                  onPress={handleMicPress}
                />
              )}

            <AlwaysVisibleControls
              strings={strings}
              keypadMode={context.keypadMode}
              inConversation={inConversation}
              onRepeat={() => userDispatch({ type: "REPEAT" })}
              onHelper={() => {
                setIsPlayingScript(false);
                userDispatch({ type: "HELPER" });
              }}
              onToggleKeypad={() =>
                userDispatch({ type: "TOGGLE_KEYPAD", enabled: !context.keypadMode })
              }
            />
          </>
        )}

        <div className="dev-toolbar">
          <label className="toggle-row" style={{ fontSize: "15px", marginRight: "auto" }}>
            <input
              type="checkbox"
              checked={autoBargeIn}
              onChange={(e) => setAutoBargeIn(e.target.checked)}
              data-testid="barge-in-toggle"
            />
            Auto interrupt (mic)
          </label>

          <button
            type="button"
            className="dev-btn"
            aria-expanded={demoOpen}
            onClick={() => setDemoOpen((v) => !v)}
            data-testid="toggle-demo-panel"
          >
            Demo
          </button>

          <button
            type="button"
            className="dev-btn"
            aria-expanded={debugOpen}
            onClick={() => setDebugOpen((v) => !v)}
            data-testid="toggle-debug-panel"
          >
            Debug
          </button>
        </div>

        {demoOpen && (
          <DemoPanel
            context={context}
            demoLang={demoLang}
            muted={muted}
            isPlayingScript={isPlayingScript}
            onChangeDemoLang={(l) => setDemoLang(l)}
            onInjectSpeech={handleInjectDemoSpeech}
            onInjectSilence={() => {
              cancelActiveSpeechAndTimers();
              stopActiveListening();
              handleSttOutcome({ kind: "silence" });
            }}
            onInjectMicDenied={() => {
              cancelActiveSpeechAndTimers();
              stopActiveListening();
              handleSttOutcome({ kind: "denied" });
            }}
            onPlayWholeScript={() => {
              setLiveTranscript("");
              cancelActiveSpeechAndTimers();
              stopActiveListening();
              dispatch({ type: "RESET" });
              setIsPlayingScript(true);
            }}
            onSelectProfile={(profileId) => dispatch({ type: "SET_PROFILE", profileId })}
            onToggleLookupFailure={(enabled) =>
              dispatch({ type: "SET_SIMULATE_LOOKUP_FAILURE", enabled })
            }
            onToggleMute={(m) => setMuted(m)}
            onClearDemoData={() => {
              clearDemoCase();
              setSavedCase(null);
            }}
            onReset={() => {
              setIsPlayingScript(false);
              setLiveTranscript("");
              userDispatch({ type: "RESET" });
            }}
          />
        )}

        {debugOpen && <DebugPanel context={context} voiceInfo={voiceInfo} />}
      </main>
    </div>
  );
}
